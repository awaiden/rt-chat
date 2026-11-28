import { and, asc, desc, eq, lt } from "drizzle-orm";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import { channels, db, messages, serverMembers, servers, user } from "../../db";
import { chatBroker } from "./chat.broker";
import type {
  CreateChannelInput,
  CreateMessageInput,
  CreateServerInput,
  ListMessagesQuery,
  UpdateChannelInput,
  UpdateMemberRoleInput,
  UpdateMessageInput,
  UpdateServerInput,
} from "./chat.schema";

const DEFAULT_ICON_COLOR = "#5865F2";

function computeInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || "SV";
}

async function requireMembership(userId: string, serverId: number) {
  const [membership] = await db
    .select()
    .from(serverMembers)
    .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));

  if (!membership) {
    throw new ForbiddenError("You are not a member of this server");
  }

  return membership;
}

async function requireChannelAccess(userId: string, channelId: number) {
  const [channel] = await db.select().from(channels).where(eq(channels.id, channelId));

  if (!channel) {
    throw new NotFoundError("Channel not found");
  }

  const membership = await requireMembership(userId, channel.serverId);
  return { channel, membership };
}

/** Data-access and business-logic service for chat servers, channels, messages, and members. */
export const chatService = {
  async listUserServers(userId: string) {
    return db
      .select({
        id: servers.id,
        name: servers.name,
        iconColor: servers.iconColor,
        initials: servers.initials,
        inviteCode: servers.inviteCode,
        ownerId: servers.ownerId,
        createdAt: servers.createdAt,
        role: serverMembers.role,
      })
      .from(serverMembers)
      .innerJoin(servers, eq(serverMembers.serverId, servers.id))
      .where(eq(serverMembers.userId, userId))
      .orderBy(asc(servers.createdAt));
  },

  async createServer(userId: string, input: CreateServerInput) {
    const inviteCode = crypto.randomUUID().slice(0, 8);
    const initials = computeInitials(input.name);
    const iconColor = input.iconColor ?? DEFAULT_ICON_COLOR;

    const [server] = await db
      .insert(servers)
      .values({
        name: input.name,
        iconColor,
        initials,
        inviteCode,
        ownerId: userId,
      })
      .returning();

    await db.insert(serverMembers).values({
      serverId: server.id,
      userId,
      role: "owner",
    });

    const [channel] = await db
      .insert(channels)
      .values({
        serverId: server.id,
        name: "general",
        topic: "General discussion",
      })
      .returning();

    chatBroker.addServerToUser(userId, server.id);

    return { server, channel };
  },

  async joinServerByInviteCode(userId: string, inviteCode: string) {
    const [server] = await db
      .select()
      .from(servers)
      .where(eq(servers.inviteCode, inviteCode));

    if (!server) {
      throw new NotFoundError("Invalid invite code");
    }

    const [existing] = await db
      .select()
      .from(serverMembers)
      .where(and(eq(serverMembers.serverId, server.id), eq(serverMembers.userId, userId)));

    if (!existing) {
      await db.insert(serverMembers).values({
        serverId: server.id,
        userId,
        role: "member",
      });

      chatBroker.addServerToUser(userId, server.id);
      chatBroker.publishToServer(server.id, "member:joined", {
        serverId: server.id,
        userId,
      });
    }

    return server;
  },

  async leaveServer(userId: string, serverId: number) {
    const membership = await requireMembership(userId, serverId);

    if (membership.role === "owner") {
      throw new BadRequestError("Server owner cannot leave without deleting the server");
    }

    await db
      .delete(serverMembers)
      .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));
  },

  async deleteServer(userId: string, serverId: number) {
    const membership = await requireMembership(userId, serverId);

    if (membership.role !== "owner") {
      throw new ForbiddenError("Only the server owner can delete the server");
    }

    const members = await db
      .select({ userId: serverMembers.userId })
      .from(serverMembers)
      .where(eq(serverMembers.serverId, serverId));

    const [deleted] = await db.delete(servers).where(eq(servers.id, serverId)).returning();
    if (!deleted) {
      throw new NotFoundError("Server not found");
    }

    chatBroker.publishToServer(serverId, "server:deleted", { serverId });
    for (const member of members) {
      chatBroker.removeServerFromUser(member.userId, serverId);
    }

    return deleted;
  },

  async updateServer(userId: string, serverId: number, input: UpdateServerInput) {
    const membership = await requireMembership(userId, serverId);
    if (membership.role !== "owner" && membership.role !== "admin") {
      throw new ForbiddenError("Only owners and admins can update server settings");
    }

    const updates: { name?: string; initials?: string; iconColor?: string } = {};
    if (input.name !== undefined) {
      updates.name = input.name;
      updates.initials = computeInitials(input.name);
    }
    if (input.iconColor !== undefined) {
      updates.iconColor = input.iconColor;
    }

    const [updated] = await db
      .update(servers)
      .set(updates)
      .where(eq(servers.id, serverId))
      .returning();

    if (!updated) {
      throw new NotFoundError("Server not found");
    }

    chatBroker.publishToServer(serverId, "server:updated", { server: updated });
    return updated;
  },

  async regenerateInviteCode(userId: string, serverId: number) {
    const membership = await requireMembership(userId, serverId);
    if (membership.role !== "owner" && membership.role !== "admin") {
      throw new ForbiddenError("Only owners and admins can regenerate invite codes");
    }

    const inviteCode = crypto.randomUUID().slice(0, 8);
    const [updated] = await db
      .update(servers)
      .set({ inviteCode })
      .where(eq(servers.id, serverId))
      .returning();

    if (!updated) {
      throw new NotFoundError("Server not found");
    }

    chatBroker.publishToServer(serverId, "server:updated", { server: updated });
    return updated;
  },

  async updateChannel(userId: string, channelId: number, input: UpdateChannelInput) {
    const { channel, membership } = await requireChannelAccess(userId, channelId);
    if (membership.role !== "owner" && membership.role !== "admin") {
      throw new ForbiddenError("Only owners and admins can update channels");
    }

    const updates: { name?: string; topic?: string } = {};
    if (input.name !== undefined) {
      updates.name = input.name;
    }
    if (input.topic !== undefined) {
      updates.topic = input.topic;
    }

    const [updated] = await db
      .update(channels)
      .set(updates)
      .where(eq(channels.id, channelId))
      .returning();

    if (!updated) {
      throw new NotFoundError("Channel not found");
    }

    chatBroker.publishToServer(channel.serverId, "channel:updated", { channel: updated });
    return updated;
  },

  async updateMemberRole(
    userId: string,
    serverId: number,
    targetUserId: string,
    input: UpdateMemberRoleInput,
  ) {
    const membership = await requireMembership(userId, serverId);
    if (membership.role !== "owner") {
      throw new ForbiddenError("Only the server owner can change member roles");
    }
    if (userId === targetUserId) {
      throw new BadRequestError("Cannot change your own role");
    }

    const [updated] = await db
      .update(serverMembers)
      .set({ role: input.role })
      .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, targetUserId)))
      .returning();

    if (!updated) {
      throw new NotFoundError("Member not found");
    }

    chatBroker.publishToServer(serverId, "member:updated", {
      serverId,
      userId: targetUserId,
      role: updated.role,
    });
    return updated;
  },

  async kickMember(userId: string, serverId: number, targetUserId: string) {
    const membership = await requireMembership(userId, serverId);
    if (membership.role !== "owner" && membership.role !== "admin") {
      throw new ForbiddenError("Only owners and admins can kick members");
    }
    if (userId === targetUserId) {
      throw new BadRequestError("Cannot kick yourself");
    }

    const [target] = await db
      .select()
      .from(serverMembers)
      .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, targetUserId)));

    if (!target) {
      throw new NotFoundError("Member not found");
    }
    if (membership.role === "admin" && target.role !== "member") {
      throw new ForbiddenError("Admins can only kick regular members");
    }

    await db
      .delete(serverMembers)
      .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, targetUserId)));

    chatBroker.removeServerFromUser(targetUserId, serverId);
    chatBroker.publishToServer(serverId, "member:removed", { serverId, userId: targetUserId });
  },

  async transferOwnership(userId: string, serverId: number, newOwnerId: string) {
    const membership = await requireMembership(userId, serverId);
    if (membership.role !== "owner") {
      throw new ForbiddenError("Only the server owner can transfer ownership");
    }
    if (userId === newOwnerId) {
      throw new BadRequestError("You are already the owner");
    }

    const [target] = await db
      .select()
      .from(serverMembers)
      .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, newOwnerId)));

    if (!target) {
      throw new NotFoundError("Target user is not a member of this server");
    }

    const [updatedServer] = await db
      .update(servers)
      .set({ ownerId: newOwnerId })
      .where(eq(servers.id, serverId))
      .returning();

    if (!updatedServer) {
      throw new NotFoundError("Server not found");
    }

    await db
      .update(serverMembers)
      .set({ role: "admin" })
      .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));

    await db
      .update(serverMembers)
      .set({ role: "owner" })
      .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, newOwnerId)));

    chatBroker.publishToServer(serverId, "server:updated", { server: updatedServer });
    chatBroker.publishToServer(serverId, "member:updated", {
      serverId,
      userId,
      role: "admin",
    });
    chatBroker.publishToServer(serverId, "member:updated", {
      serverId,
      userId: newOwnerId,
      role: "owner",
    });

    return updatedServer;
  },

  async listChannels(userId: string, serverId: number) {
    await requireMembership(userId, serverId);
    return db
      .select()
      .from(channels)
      .where(eq(channels.serverId, serverId))
      .orderBy(asc(channels.createdAt));
  },

  async createChannel(userId: string, serverId: number, input: CreateChannelInput) {
    await requireMembership(userId, serverId);

    const [channel] = await db
      .insert(channels)
      .values({
        serverId,
        name: input.name,
        topic: input.topic ?? null,
      })
      .returning();

    chatBroker.publishToServer(serverId, "channel:created", { channel });
    return channel;
  },

  async deleteChannel(userId: string, channelId: number) {
    const { channel, membership } = await requireChannelAccess(userId, channelId);

    if (membership.role !== "owner" && membership.role !== "admin") {
      throw new ForbiddenError("Only server owners or admins can delete channels");
    }

    await db.delete(channels).where(eq(channels.id, channelId));
    chatBroker.publishToServer(channel.serverId, "channel:deleted", {
      channelId,
      serverId: channel.serverId,
    });
  },

  async listMessages(userId: string, channelId: number, query: ListMessagesQuery) {
    await requireChannelAccess(userId, channelId);

    const whereClause = query.cursor
      ? and(eq(messages.channelId, channelId), lt(messages.id, query.cursor))
      : eq(messages.channelId, channelId);

    const rows = await db
      .select({
        id: messages.id,
        channelId: messages.channelId,
        authorId: messages.authorId,
        content: messages.content,
        editedAt: messages.editedAt,
        createdAt: messages.createdAt,
        author: {
          id: user.id,
          name: user.name,
          image: user.image,
        },
      })
      .from(messages)
      .innerJoin(user, eq(messages.authorId, user.id))
      .where(whereClause)
      .orderBy(desc(messages.id))
      .limit(query.limit);

    const chronological = rows.reverse();
    const nextCursor = chronological.length === query.limit ? chronological[0].id : null;

    return { messages: chronological, nextCursor };
  },

  async sendMessage(userId: string, channelId: number, input: CreateMessageInput) {
    const { channel } = await requireChannelAccess(userId, channelId);

    const [inserted] = await db
      .insert(messages)
      .values({
        channelId,
        authorId: userId,
        content: input.content,
      })
      .returning();

    const [author] = await db
      .select({ id: user.id, name: user.name, image: user.image })
      .from(user)
      .where(eq(user.id, userId));

    const message = {
      ...inserted,
      author: author ?? { id: userId, name: "Unknown", image: null },
    };

    chatBroker.publishToServer(channel.serverId, "message:created", { message });
    return message;
  },

  async editMessage(userId: string, messageId: number, input: UpdateMessageInput) {
    const [existing] = await db.select().from(messages).where(eq(messages.id, messageId));
    if (!existing) {
      throw new NotFoundError("Message not found");
    }

    const { channel } = await requireChannelAccess(userId, existing.channelId);

    if (existing.authorId !== userId) {
      throw new ForbiddenError("You can only edit your own messages");
    }

    const [updated] = await db
      .update(messages)
      .set({ content: input.content, editedAt: new Date() })
      .where(eq(messages.id, messageId))
      .returning();

    const [author] = await db
      .select({ id: user.id, name: user.name, image: user.image })
      .from(user)
      .where(eq(user.id, userId));

    const message = {
      ...updated,
      author: author ?? { id: userId, name: "Unknown", image: null },
    };

    chatBroker.publishToServer(channel.serverId, "message:updated", { message });
    return message;
  },

  async deleteMessage(userId: string, messageId: number) {
    const [existing] = await db.select().from(messages).where(eq(messages.id, messageId));
    if (!existing) {
      throw new NotFoundError("Message not found");
    }

    const { channel, membership } = await requireChannelAccess(userId, existing.channelId);

    if (
      existing.authorId !== userId &&
      membership.role !== "owner" &&
      membership.role !== "admin"
    ) {
      throw new ForbiddenError("You do not have permission to delete this message");
    }

    await db.delete(messages).where(eq(messages.id, messageId));
    chatBroker.publishToServer(channel.serverId, "message:deleted", {
      messageId,
      channelId: existing.channelId,
    });
  },

  async listMembers(userId: string, serverId: number) {
    await requireMembership(userId, serverId);

    const rows = await db
      .select({
        id: serverMembers.id,
        serverId: serverMembers.serverId,
        userId: serverMembers.userId,
        role: serverMembers.role,
        joinedAt: serverMembers.joinedAt,
        user: {
          id: user.id,
          name: user.name,
          image: user.image,
        },
      })
      .from(serverMembers)
      .innerJoin(user, eq(serverMembers.userId, user.id))
      .where(eq(serverMembers.serverId, serverId))
      .orderBy(asc(serverMembers.joinedAt));

    const onlineUserIds = chatBroker.getOnlineUserIds();

    return rows.map((row) => ({
      ...row,
      online: onlineUserIds.has(row.userId),
    }));
  },
};

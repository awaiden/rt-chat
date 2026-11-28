import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import { db, directMessages, friendships, user } from "../../db";
import { chatBroker } from "../chat/chat.broker";
import type { CreateDmInput, SendFriendRequestInput, UpdateDmInput } from "./friends.schema";

async function findFriendshipBetween(userA: string, userB: string) {
  const [row] = await db
    .select()
    .from(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, userA), eq(friendships.addresseeId, userB)),
        and(eq(friendships.requesterId, userB), eq(friendships.addresseeId, userA)),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function assertAcceptedFriends(userA: string, userB: string) {
  const friendship = await findFriendshipBetween(userA, userB);
  if (!friendship || friendship.status !== "accepted") {
    throw new ForbiddenError("You can only message accepted friends");
  }
  return friendship;
}

export const friendsService = {
  async listFriends(userId: string) {
    const rows = await db
      .select()
      .from(friendships)
      .where(or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId)));

    const otherUserIds = Array.from(
      new Set(rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId))),
    );

    const usersMap = new Map<
      string,
      { id: string; name: string; email: string; image: string | null }
    >();
    if (otherUserIds.length > 0) {
      const userRows = await db
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        })
        .from(user)
        .where(or(...otherUserIds.map((id) => eq(user.id, id))));
      for (const u of userRows) {
        usersMap.set(u.id, u);
      }
    }

    const onlineIds = chatBroker.getOnlineUserIds();

    const friends: Array<{
      friendshipId: number;
      user: { id: string; name: string; email: string; image: string | null };
      online: boolean;
    }> = [];
    const incoming: Array<{
      friendshipId: number;
      user: { id: string; name: string; email: string; image: string | null };
      createdAt: Date;
    }> = [];
    const outgoing: Array<{
      friendshipId: number;
      user: { id: string; name: string; email: string; image: string | null };
      createdAt: Date;
    }> = [];
    const blocked: Array<{
      friendshipId: number;
      user: { id: string; name: string; email: string; image: string | null };
    }> = [];

    for (const row of rows) {
      const otherId = row.requesterId === userId ? row.addresseeId : row.requesterId;
      const otherUser = usersMap.get(otherId);
      if (!otherUser) continue;

      if (row.status === "accepted") {
        friends.push({
          friendshipId: row.id,
          user: otherUser,
          online: onlineIds.has(otherUser.id),
        });
      } else if (row.status === "pending") {
        if (row.addresseeId === userId) {
          incoming.push({
            friendshipId: row.id,
            user: otherUser,
            createdAt: row.createdAt,
          });
        } else {
          outgoing.push({
            friendshipId: row.id,
            user: otherUser,
            createdAt: row.createdAt,
          });
        }
      } else if (row.status === "blocked" && row.requesterId === userId) {
        blocked.push({
          friendshipId: row.id,
          user: otherUser,
        });
      }
    }

    return { friends, incoming, outgoing, blocked };
  },

  async sendFriendRequest(userId: string, input: SendFriendRequestInput) {
    const [target] = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
      })
      .from(user)
      .where(or(ilike(user.email, input.identifier), ilike(user.name, input.identifier)))
      .limit(1);

    if (!target) {
      throw new NotFoundError("User not found");
    }

    if (target.id === userId) {
      throw new BadRequestError("Cannot send a friend request to yourself");
    }

    const existing = await findFriendshipBetween(userId, target.id);
    if (existing) {
      if (existing.status === "blocked") {
        throw new ForbiddenError("Cannot send friend request to this user");
      }
      if (existing.status === "accepted") {
        throw new BadRequestError("You are already friends with this user");
      }
      throw new BadRequestError("A friend request already exists");
    }

    const [created] = await db
      .insert(friendships)
      .values({
        requesterId: userId,
        addresseeId: target.id,
        status: "pending",
      })
      .returning();

    const [requester] = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
      })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    chatBroker.publishToUser(target.id, "friend:request", {
      friendshipId: created.id,
      user: requester ?? { id: userId, name: "User", email: "", image: null },
      createdAt: created.createdAt,
    });

    return { friendship: created };
  },

  async acceptFriendRequest(userId: string, friendshipId: number) {
    const [existing] = await db
      .select()
      .from(friendships)
      .where(eq(friendships.id, friendshipId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Friend request not found");
    }

    if (existing.addresseeId !== userId) {
      throw new ForbiddenError("Only the recipient can accept this friend request");
    }

    if (existing.status !== "pending") {
      throw new BadRequestError("Friend request is not pending");
    }

    const [updated] = await db
      .update(friendships)
      .set({ status: "accepted", updatedAt: new Date() })
      .where(eq(friendships.id, friendshipId))
      .returning();

    chatBroker.publishToUser(existing.requesterId, "friend:updated", { friendship: updated });
    chatBroker.publishToUser(existing.addresseeId, "friend:updated", { friendship: updated });

    return { friendship: updated };
  },

  async declineFriendRequest(userId: string, friendshipId: number) {
    const [existing] = await db
      .select()
      .from(friendships)
      .where(eq(friendships.id, friendshipId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Friend request not found");
    }

    if (existing.addresseeId !== userId) {
      throw new ForbiddenError("Only the recipient can decline this friend request");
    }

    if (existing.status !== "pending") {
      throw new BadRequestError("Friend request is not pending");
    }

    await db.delete(friendships).where(eq(friendships.id, friendshipId));

    chatBroker.publishToUser(existing.requesterId, "friend:removed", { friendshipId });
    chatBroker.publishToUser(existing.addresseeId, "friend:removed", { friendshipId });
  },

  async removeFriendship(userId: string, friendshipId: number) {
    const [existing] = await db
      .select()
      .from(friendships)
      .where(eq(friendships.id, friendshipId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Friendship not found");
    }

    if (existing.requesterId !== userId && existing.addresseeId !== userId) {
      throw new ForbiddenError("You do not have permission to remove this friendship");
    }

    if (existing.status === "blocked") {
      throw new BadRequestError("Use unblock to remove a block");
    }

    await db.delete(friendships).where(eq(friendships.id, friendshipId));

    chatBroker.publishToUser(existing.requesterId, "friend:removed", { friendshipId });
    chatBroker.publishToUser(existing.addresseeId, "friend:removed", { friendshipId });
  },

  async blockUser(userId: string, targetUserId: string) {
    if (targetUserId === userId) {
      throw new BadRequestError("Cannot block yourself");
    }

    const [target] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, targetUserId))
      .limit(1);

    if (!target) {
      throw new NotFoundError("User not found");
    }

    const existing = await findFriendshipBetween(userId, targetUserId);
    if (existing) {
      await db.delete(friendships).where(eq(friendships.id, existing.id));
    }

    const [blocked] = await db
      .insert(friendships)
      .values({
        requesterId: userId,
        addresseeId: targetUserId,
        status: "blocked",
      })
      .returning();

    if (existing) {
      chatBroker.publishToUser(userId, "friend:removed", { friendshipId: existing.id });
      chatBroker.publishToUser(targetUserId, "friend:removed", { friendshipId: existing.id });
    }

    return { blocked };
  },

  async unblockUser(userId: string, targetUserId: string) {
    const [deleted] = await db
      .delete(friendships)
      .where(
        and(
          eq(friendships.requesterId, userId),
          eq(friendships.addresseeId, targetUserId),
          eq(friendships.status, "blocked"),
        ),
      )
      .returning();

    if (!deleted) {
      throw new NotFoundError("Block record not found");
    }
  },

  async listDmThreads(userId: string) {
    const { friends } = await this.listFriends(userId);
    const threads = await Promise.all(
      friends.map(async (f) => {
        const [latest] = await db
          .select()
          .from(directMessages)
          .where(
            or(
              and(eq(directMessages.senderId, userId), eq(directMessages.recipientId, f.user.id)),
              and(eq(directMessages.senderId, f.user.id), eq(directMessages.recipientId, userId)),
            ),
          )
          .orderBy(desc(directMessages.createdAt))
          .limit(1);

        return {
          friend: f.user,
          online: f.online,
          latestMessage: latest
            ? {
                id: latest.id,
                content: latest.content,
                senderId: latest.senderId,
                createdAt: latest.createdAt,
              }
            : null,
        };
      }),
    );

    threads.sort((a, b) => {
      const aTime = a.latestMessage ? new Date(a.latestMessage.createdAt).getTime() : 0;
      const bTime = b.latestMessage ? new Date(b.latestMessage.createdAt).getTime() : 0;
      return bTime - aTime;
    });

    return { threads };
  },

  async listDirectMessages(userId: string, friendUserId: string) {
    await assertAcceptedFriends(userId, friendUserId);

    const rows = await db
      .select()
      .from(directMessages)
      .where(
        or(
          and(eq(directMessages.senderId, userId), eq(directMessages.recipientId, friendUserId)),
          and(eq(directMessages.senderId, friendUserId), eq(directMessages.recipientId, userId)),
        ),
      )
      .orderBy(asc(directMessages.createdAt));

    return { messages: rows };
  },

  async sendDirectMessage(userId: string, friendUserId: string, input: CreateDmInput) {
    await assertAcceptedFriends(userId, friendUserId);

    const [created] = await db
      .insert(directMessages)
      .values({
        senderId: userId,
        recipientId: friendUserId,
        content: input.content,
      })
      .returning();

    chatBroker.publishToUser(userId, "dm:created", created);
    chatBroker.publishToUser(friendUserId, "dm:created", created);

    return { message: created };
  },

  async editDirectMessage(userId: string, messageId: number, input: UpdateDmInput) {
    const [existing] = await db
      .select()
      .from(directMessages)
      .where(eq(directMessages.id, messageId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Message not found");
    }

    if (existing.senderId !== userId) {
      throw new ForbiddenError("You can only edit your own messages");
    }

    const [updated] = await db
      .update(directMessages)
      .set({ content: input.content, editedAt: new Date() })
      .where(eq(directMessages.id, messageId))
      .returning();

    chatBroker.publishToUser(existing.senderId, "dm:updated", updated);
    chatBroker.publishToUser(existing.recipientId, "dm:updated", updated);

    return { message: updated };
  },

  async deleteDirectMessage(userId: string, messageId: number) {
    const [existing] = await db
      .select()
      .from(directMessages)
      .where(eq(directMessages.id, messageId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Message not found");
    }

    if (existing.senderId !== userId) {
      throw new ForbiddenError("You can only delete your own messages");
    }

    await db.delete(directMessages).where(eq(directMessages.id, messageId));

    const payload = {
      id: messageId,
      senderId: existing.senderId,
      recipientId: existing.recipientId,
    };
    chatBroker.publishToUser(existing.senderId, "dm:deleted", payload);
    chatBroker.publishToUser(existing.recipientId, "dm:deleted", payload);
  },
};

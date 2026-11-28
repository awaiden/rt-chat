import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { errorHandler, ForbiddenError, NotFoundError } from "../../common/errors";

const mockDb = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));

const mockAuthState = vi.hoisted(() => ({
  user: null as { id: string; email: string; name: string } | null,
}));

vi.mock("../../db", () => ({
  db: mockDb,
  servers: {
    id: "servers.id",
    name: "servers.name",
    iconColor: "servers.icon_color",
    initials: "servers.initials",
    inviteCode: "servers.invite_code",
    ownerId: "servers.owner_id",
    createdAt: "servers.created_at",
  },
  serverMembers: {
    id: "server_members.id",
    serverId: "server_members.server_id",
    userId: "server_members.user_id",
    role: "server_members.role",
    joinedAt: "server_members.joined_at",
  },
  channels: {
    id: "channels.id",
    serverId: "channels.server_id",
    name: "channels.name",
    topic: "channels.topic",
    createdAt: "channels.created_at",
  },
  messages: {
    id: "messages.id",
    channelId: "messages.channel_id",
    authorId: "messages.author_id",
    content: "messages.content",
    editedAt: "messages.edited_at",
    createdAt: "messages.created_at",
  },
  user: {
    id: "user.id",
    name: "user.name",
    image: "user.image",
  },
}));

vi.mock("../../middleware/auth", async () => {
  const { createMiddleware } = await import("hono/factory");
  return {
    requireAuth: createMiddleware(async (c, next) => {
      if (!mockAuthState.user) {
        return c.json({ error: "Unauthorized" }, 401);
      }
      c.set("user", mockAuthState.user);
      c.set("session", { id: "sess-1", userId: mockAuthState.user.id });
      await next();
    }),
  };
});

import { chatBroker } from "./chat.broker";
import { chatRoutes } from "./chat.routes";
import { chatService } from "./chat.service";

function createTestApp() {
  const app = new Hono();
  app.onError(errorHandler);
  app.route("/api/chat", chatRoutes);
  return app;
}

function mockSelectWhere(result: unknown[]) {
  const where = vi.fn().mockResolvedValue(result);
  const from = vi.fn().mockReturnValue({ where });
  mockDb.select.mockReturnValueOnce({ from });
  return { from, where };
}

function mockSelectWhereOrderBy(result: unknown[]) {
  const orderBy = vi.fn().mockResolvedValue(result);
  const where = vi.fn().mockReturnValue({ orderBy });
  const from = vi.fn().mockReturnValue({ where });
  mockDb.select.mockReturnValueOnce({ from });
  return { from, where, orderBy };
}

function mockInsertReturning(result: unknown[]) {
  const returning = vi.fn().mockResolvedValue(result);
  const values = vi.fn().mockReturnValue({ returning });
  mockDb.insert.mockReturnValueOnce({ values });
  return { values, returning };
}

function mockInsertVoid() {
  const values = vi.fn().mockResolvedValue(undefined);
  mockDb.insert.mockReturnValueOnce({ values });
  return { values };
}

function mockUpdateReturning(result: unknown[]) {
  const returning = vi.fn().mockResolvedValue(result);
  const where = vi.fn().mockReturnValue({ returning });
  const set = vi.fn().mockReturnValue({ where });
  mockDb.update.mockReturnValueOnce({ set });
  return { set, where, returning };
}

describe("chatRoutes auth & authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.user = null;
  });

  it("returns 401 when unauthenticated", async () => {
    const app = createTestApp();

    const [serversRes, channelsRes, messagesRes, membersRes] = await Promise.all([
      app.request("/api/chat/servers"),
      app.request("/api/chat/servers/1/channels"),
      app.request("/api/chat/channels/1/messages"),
      app.request("/api/chat/servers/1/members"),
    ]);

    expect(serversRes.status).toBe(401);
    expect(channelsRes.status).toBe(401);
    expect(messagesRes.status).toBe(401);
    expect(membersRes.status).toBe(401);
  });

  it("returns 403 when non-member accesses server channels, messages, or members", async () => {
    mockAuthState.user = { id: "u-outsider", email: "out@example.com", name: "Outsider" };
    const app = createTestApp();

    // GET /servers/1/channels -> requireMembership returns []
    mockSelectWhere([]);
    const channelsRes = await app.request("/api/chat/servers/1/channels");
    expect(channelsRes.status).toBe(403);

    // GET /channels/10/messages -> channel exists, requireMembership returns []
    mockSelectWhere([{ id: 10, serverId: 1, name: "general" }]);
    mockSelectWhere([]);
    const messagesRes = await app.request("/api/chat/channels/10/messages");
    expect(messagesRes.status).toBe(403);

    // GET /servers/1/members -> requireMembership returns []
    mockSelectWhere([]);
    const membersRes = await app.request("/api/chat/servers/1/members");
    expect(membersRes.status).toBe(403);
  });
});

describe("chatService - Server CRUD", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("createServer creates server, owner membership, and #general channel", async () => {
    const createdServer = {
      id: 1,
      name: "Acme HQ",
      iconColor: "#5865F2",
      initials: "AH",
      inviteCode: "abcd1234",
      ownerId: "u1",
    };
    const generalChannel = {
      id: 10,
      serverId: 1,
      name: "general",
      topic: "General discussion",
    };

    const serverInsert = mockInsertReturning([createdServer]);
    const memberInsert = mockInsertVoid();
    const channelInsert = mockInsertReturning([generalChannel]);

    const result = await chatService.createServer("u1", { name: "Acme HQ" });

    expect(result).toEqual({ server: createdServer, channel: generalChannel });
    expect(serverInsert.values).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Acme HQ",
        initials: "AH",
        ownerId: "u1",
      }),
    );
    expect(memberInsert.values).toHaveBeenCalledWith({
      serverId: 1,
      userId: "u1",
      role: "owner",
    });
    expect(channelInsert.values).toHaveBeenCalledWith({
      serverId: 1,
      name: "general",
      topic: "General discussion",
    });
  });

  it("joinServerByInviteCode adds member when invite code is valid", async () => {
    const server = { id: 2, name: "Dev Hub", inviteCode: "dev12345", ownerId: "u1" };
    mockSelectWhere([server]);
    mockSelectWhere([]); // not yet a member
    const memberInsert = mockInsertVoid();

    const result = await chatService.joinServerByInviteCode("u2", "dev12345");

    expect(result).toEqual(server);
    expect(memberInsert.values).toHaveBeenCalledWith({
      serverId: 2,
      userId: "u2",
      role: "member",
    });
  });

  it("joinServerByInviteCode throws NotFoundError for invalid invite code", async () => {
    mockSelectWhere([]);

    await expect(chatService.joinServerByInviteCode("u2", "badcode")).rejects.toThrow(
      new NotFoundError("Invalid invite code"),
    );
  });

  it("deleteServer allows owner and rejects non-owner with ForbiddenError", async () => {
    const deleted = { id: 1, name: "Acme HQ", ownerId: "u1" };
    mockSelectWhere([{ serverId: 1, userId: "u1", role: "owner" }]);
    mockSelectWhere([{ userId: "u1" }, { userId: "u2" }]);
    const returning = vi.fn().mockResolvedValue([deleted]);
    const where = vi.fn().mockReturnValue({ returning });
    mockDb.delete.mockReturnValueOnce({ where });

    const publishSpy = vi.spyOn(chatBroker, "publishToServer");
    const removeSpy = vi.spyOn(chatBroker, "removeServerFromUser");

    const res = await chatService.deleteServer("u1", 1);
    expect(res).toEqual(deleted);
    expect(publishSpy).toHaveBeenCalledWith(1, "server:deleted", { serverId: 1 });
    expect(removeSpy).toHaveBeenCalledWith("u1", 1);
    expect(removeSpy).toHaveBeenCalledWith("u2", 1);

    mockSelectWhere([{ serverId: 1, userId: "u2", role: "member" }]);
    await expect(chatService.deleteServer("u2", 1)).rejects.toThrow(
      new ForbiddenError("Only the server owner can delete the server"),
    );
  });
});

describe("chatService - Channel CRUD", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("listChannels returns channels for a server member", async () => {
    const rows = [{ id: 10, serverId: 1, name: "general" }];
    mockSelectWhere([{ serverId: 1, userId: "u1", role: "member" }]);
    mockSelectWhereOrderBy(rows);

    const result = await chatService.listChannels("u1", 1);
    expect(result).toEqual(rows);
  });

  it("createChannel creates a channel for a server member", async () => {
    const created = { id: 11, serverId: 1, name: "random", topic: "Off-topic" };
    mockSelectWhere([{ serverId: 1, userId: "u1", role: "member" }]);
    const { values } = mockInsertReturning([created]);

    const result = await chatService.createChannel("u1", 1, {
      name: "random",
      topic: "Off-topic",
    });

    expect(result).toEqual(created);
    expect(values).toHaveBeenCalledWith({
      serverId: 1,
      name: "random",
      topic: "Off-topic",
    });
  });

  it("deleteChannel allows owner/admin and rejects regular member", async () => {
    // Owner succeeds
    mockSelectWhere([{ id: 11, serverId: 1, name: "random" }]);
    mockSelectWhere([{ serverId: 1, userId: "u1", role: "owner" }]);
    const where = vi.fn().mockResolvedValue(undefined);
    mockDb.delete.mockReturnValueOnce({ where });

    await expect(chatService.deleteChannel("u1", 11)).resolves.toBeUndefined();

    // Regular member fails
    mockSelectWhere([{ id: 11, serverId: 1, name: "random" }]);
    mockSelectWhere([{ serverId: 1, userId: "u2", role: "member" }]);

    await expect(chatService.deleteChannel("u2", 11)).rejects.toThrow(
      new ForbiddenError("Only server owners or admins can delete channels"),
    );
  });
});

describe("chatService - Message CRUD", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("listMessages returns chronological messages and nextCursor", async () => {
    mockSelectWhere([{ id: 10, serverId: 1, name: "general" }]);
    mockSelectWhere([{ serverId: 1, userId: "u1", role: "member" }]);

    const descRows = [
      { id: 2, content: "Second", authorId: "u1", author: { id: "u1", name: "Alice", image: null } },
      { id: 1, content: "First", authorId: "u1", author: { id: "u1", name: "Alice", image: null } },
    ];
    const limit = vi.fn().mockResolvedValue(descRows);
    const orderBy = vi.fn().mockReturnValue({ limit });
    const where = vi.fn().mockReturnValue({ orderBy });
    const innerJoin = vi.fn().mockReturnValue({ where });
    const from = vi.fn().mockReturnValue({ innerJoin });
    mockDb.select.mockReturnValueOnce({ from });

    const result = await chatService.listMessages("u1", 10, { limit: 50 });

    expect(result.messages.map((m) => m.id)).toEqual([1, 2]);
    expect(result.nextCursor).toBeNull();
  });

  it("sendMessage inserts message and returns it with author", async () => {
    mockSelectWhere([{ id: 10, serverId: 1, name: "general" }]);
    mockSelectWhere([{ serverId: 1, userId: "u1", role: "member" }]);
    const inserted = { id: 5, channelId: 10, authorId: "u1", content: "Hello!" };
    mockInsertReturning([inserted]);
    mockSelectWhere([{ id: "u1", name: "Alice", image: null }]);

    const result = await chatService.sendMessage("u1", 10, { content: "Hello!" });

    expect(result).toEqual({
      ...inserted,
      author: { id: "u1", name: "Alice", image: null },
    });
  });

  it("editMessage allows author and rejects other users with ForbiddenError", async () => {
    const existing = { id: 5, channelId: 10, authorId: "u1", content: "Hello!" };

    // Author edits own message
    mockSelectWhere([existing]);
    mockSelectWhere([{ id: 10, serverId: 1, name: "general" }]);
    mockSelectWhere([{ serverId: 1, userId: "u1", role: "member" }]);
    const updated = { ...existing, content: "Edited!", editedAt: new Date() };
    const returning = vi.fn().mockResolvedValue([updated]);
    const where = vi.fn().mockReturnValue({ returning });
    const set = vi.fn().mockReturnValue({ where });
    mockDb.update.mockReturnValueOnce({ set });
    mockSelectWhere([{ id: "u1", name: "Alice", image: null }]);

    const res = await chatService.editMessage("u1", 5, { content: "Edited!" });
    expect(res.content).toBe("Edited!");

    // Other user cannot edit
    mockSelectWhere([existing]);
    mockSelectWhere([{ id: 10, serverId: 1, name: "general" }]);
    mockSelectWhere([{ serverId: 1, userId: "u2", role: "owner" }]);

    await expect(chatService.editMessage("u2", 5, { content: "Hacked" })).rejects.toThrow(
      new ForbiddenError("You can only edit your own messages"),
    );
  });

  it("deleteMessage allows author or admin/owner, and rejects other members", async () => {
    const existing = { id: 5, channelId: 10, authorId: "u1", content: "Hello!" };

    // Admin deletes another user's message
    mockSelectWhere([existing]);
    mockSelectWhere([{ id: 10, serverId: 1, name: "general" }]);
    mockSelectWhere([{ serverId: 1, userId: "u-admin", role: "admin" }]);
    const where = vi.fn().mockResolvedValue(undefined);
    mockDb.delete.mockReturnValueOnce({ where });

    await expect(chatService.deleteMessage("u-admin", 5)).resolves.toBeUndefined();

    // Regular member cannot delete another user's message
    mockSelectWhere([existing]);
    mockSelectWhere([{ id: 10, serverId: 1, name: "general" }]);
    mockSelectWhere([{ serverId: 1, userId: "u2", role: "member" }]);

    await expect(chatService.deleteMessage("u2", 5)).rejects.toThrow(
      new ForbiddenError("You do not have permission to delete this message"),
    );
  });
});

describe("chatBroker", () => {
  const createdClientIds: string[] = [];

  afterEach(() => {
    for (const id of createdClientIds.splice(0)) {
      chatBroker.unsubscribe(id);
    }
  });

  it("publishToServer delivers events to subscribed server members only", () => {
    const memberSend = vi.fn();
    const otherServerSend = vi.fn();

    const c1 = chatBroker.subscribe("u1", [100], memberSend);
    const c2 = chatBroker.subscribe("u2", [200], otherServerSend);
    createdClientIds.push(c1, c2);

    memberSend.mockClear();
    otherServerSend.mockClear();

    chatBroker.publishToServer(100, "message:created", { message: { id: 1, content: "Hi" } });

    expect(memberSend).toHaveBeenCalledOnce();
    expect(memberSend).toHaveBeenCalledWith("message:created", {
      message: { id: 1, content: "Hi" },
    });
    expect(otherServerSend).not.toHaveBeenCalled();

    chatBroker.unsubscribe(c1);
    memberSend.mockClear();

    chatBroker.publishToServer(100, "message:deleted", { messageId: 1, channelId: 10 });
    expect(memberSend).not.toHaveBeenCalled();
  });
});

describe("chatRoutes - Server Management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.user = { id: "u-owner", email: "owner@example.com", name: "Owner" };
  });

  it("PATCH /servers/:serverId allows owner/admin, rejects member, and broadcasts server:updated", async () => {
    const app = createTestApp();
    const updatedServer = { id: 1, name: "New Name", initials: "NN", iconColor: "#111111" };
    const publishSpy = vi.spyOn(chatBroker, "publishToServer");

    mockSelectWhere([{ serverId: 1, userId: "u-owner", role: "owner" }]);
    mockUpdateReturning([updatedServer]);
    const res = await app.request("/api/chat/servers/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "New Name", iconColor: "#111111" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ server: updatedServer });
    expect(publishSpy).toHaveBeenCalledWith(1, "server:updated", { server: updatedServer });

    mockAuthState.user = { id: "u-member", email: "member@example.com", name: "Member" };
    mockSelectWhere([{ serverId: 1, userId: "u-member", role: "member" }]);
    const forbiddenRes = await app.request("/api/chat/servers/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Nope" }),
    });
    expect(forbiddenRes.status).toBe(403);
  });

  it("POST /servers/:serverId/invite regenerates inviteCode for owner/admin and rejects member", async () => {
    const app = createTestApp();
    const updatedServer = { id: 1, name: "Acme", inviteCode: "newcode1" };
    const publishSpy = vi.spyOn(chatBroker, "publishToServer");

    mockAuthState.user = { id: "u-admin", email: "admin@example.com", name: "Admin" };
    mockSelectWhere([{ serverId: 1, userId: "u-admin", role: "admin" }]);
    mockUpdateReturning([updatedServer]);
    const res = await app.request("/api/chat/servers/1/invite", { method: "POST" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ server: updatedServer });
    expect(publishSpy).toHaveBeenCalledWith(1, "server:updated", { server: updatedServer });

    mockAuthState.user = { id: "u-member", email: "member@example.com", name: "Member" };
    mockSelectWhere([{ serverId: 1, userId: "u-member", role: "member" }]);
    const forbiddenRes = await app.request("/api/chat/servers/1/invite", { method: "POST" });
    expect(forbiddenRes.status).toBe(403);
  });

  it("PATCH /channels/:channelId updates channel for owner/admin, rejects member, and broadcasts channel:updated", async () => {
    const app = createTestApp();
    const updatedChannel = { id: 10, serverId: 1, name: "announcements", topic: "News" };
    const publishSpy = vi.spyOn(chatBroker, "publishToServer");

    mockSelectWhere([{ id: 10, serverId: 1, name: "general", topic: "" }]);
    mockSelectWhere([{ serverId: 1, userId: "u-owner", role: "owner" }]);
    mockUpdateReturning([updatedChannel]);
    const res = await app.request("/api/chat/channels/10", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "announcements", topic: "News" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ channel: updatedChannel });
    expect(publishSpy).toHaveBeenCalledWith(1, "channel:updated", { channel: updatedChannel });

    mockAuthState.user = { id: "u-member", email: "member@example.com", name: "Member" };
    mockSelectWhere([{ id: 10, serverId: 1, name: "general", topic: "" }]);
    mockSelectWhere([{ serverId: 1, userId: "u-member", role: "member" }]);
    const forbiddenRes = await app.request("/api/chat/channels/10", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "nope" }),
    });
    expect(forbiddenRes.status).toBe(403);
  });

  it("PATCH /servers/:serverId/members/:userId/role allows owner, prevents self-demotion, and rejects admin", async () => {
    const app = createTestApp();
    const publishSpy = vi.spyOn(chatBroker, "publishToServer");

    mockSelectWhere([{ serverId: 1, userId: "u-owner", role: "owner" }]);
    mockUpdateReturning([{ serverId: 1, userId: "u-member", role: "admin" }]);
    const res = await app.request("/api/chat/servers/1/members/u-member/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "admin" }),
    });
    expect(res.status).toBe(200);
    expect(publishSpy).toHaveBeenCalledWith(1, "member:updated", {
      serverId: 1,
      userId: "u-member",
      role: "admin",
    });

    // Cannot demote self
    mockSelectWhere([{ serverId: 1, userId: "u-owner", role: "owner" }]);
    const selfRes = await app.request("/api/chat/servers/1/members/u-owner/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "member" }),
    });
    expect(selfRes.status).toBe(400);

    // Admin cannot change roles
    mockAuthState.user = { id: "u-admin", email: "admin@example.com", name: "Admin" };
    mockSelectWhere([{ serverId: 1, userId: "u-admin", role: "admin" }]);
    const adminRes = await app.request("/api/chat/servers/1/members/u-member/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "admin" }),
    });
    expect(adminRes.status).toBe(403);
  });

  it("DELETE /servers/:serverId/members/:userId enforces kick permissions and cleans up broker", async () => {
    const app = createTestApp();
    const publishSpy = vi.spyOn(chatBroker, "publishToServer");
    const removeSpy = vi.spyOn(chatBroker, "removeServerFromUser");

    // Admin can kick member
    mockAuthState.user = { id: "u-admin", email: "admin@example.com", name: "Admin" };
    mockSelectWhere([{ serverId: 1, userId: "u-admin", role: "admin" }]);
    mockSelectWhere([{ serverId: 1, userId: "u-member", role: "member" }]);
    mockDb.delete.mockReturnValueOnce({ where: vi.fn().mockResolvedValue(undefined) });

    const res = await app.request("/api/chat/servers/1/members/u-member", { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(removeSpy).toHaveBeenCalledWith("u-member", 1);
    expect(publishSpy).toHaveBeenCalledWith(1, "member:removed", {
      serverId: 1,
      userId: "u-member",
    });

    // Admin cannot kick another admin
    mockSelectWhere([{ serverId: 1, userId: "u-admin", role: "admin" }]);
    mockSelectWhere([{ serverId: 1, userId: "u-admin-2", role: "admin" }]);
    const adminKickAdmin = await app.request("/api/chat/servers/1/members/u-admin-2", {
      method: "DELETE",
    });
    expect(adminKickAdmin.status).toBe(403);

    // Owner cannot kick self
    mockAuthState.user = { id: "u-owner", email: "owner@example.com", name: "Owner" };
    mockSelectWhere([{ serverId: 1, userId: "u-owner", role: "owner" }]);
    const ownerSelfKick = await app.request("/api/chat/servers/1/members/u-owner", {
      method: "DELETE",
    });
    expect(ownerSelfKick.status).toBe(400);
  });

  it("POST /servers/:serverId/transfer-ownership transfers ownership and broadcasts updates", async () => {
    const app = createTestApp();
    const updatedServer = { id: 1, name: "Acme", ownerId: "u-member" };
    const publishSpy = vi.spyOn(chatBroker, "publishToServer");

    mockSelectWhere([{ serverId: 1, userId: "u-owner", role: "owner" }]);
    mockSelectWhere([{ serverId: 1, userId: "u-member", role: "member" }]);
    mockUpdateReturning([updatedServer]);
    mockDb.update.mockReturnValueOnce({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
    });
    mockDb.update.mockReturnValueOnce({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
    });

    const res = await app.request("/api/chat/servers/1/transfer-ownership", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newOwnerId: "u-member" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ server: updatedServer });
    expect(publishSpy).toHaveBeenCalledWith(1, "server:updated", { server: updatedServer });
    expect(publishSpy).toHaveBeenCalledWith(1, "member:updated", {
      serverId: 1,
      userId: "u-owner",
      role: "admin",
    });
    expect(publishSpy).toHaveBeenCalledWith(1, "member:updated", {
      serverId: 1,
      userId: "u-member",
      role: "owner",
    });

    // Non-owner cannot transfer ownership
    mockAuthState.user = { id: "u-admin", email: "admin@example.com", name: "Admin" };
    mockSelectWhere([{ serverId: 1, userId: "u-admin", role: "admin" }]);
    const forbiddenRes = await app.request("/api/chat/servers/1/transfer-ownership", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newOwnerId: "u-member" }),
    });
    expect(forbiddenRes.status).toBe(403);
  });
});

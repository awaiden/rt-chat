import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BadRequestError, errorHandler, ForbiddenError, NotFoundError } from "../../common/errors";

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
  friendships: {
    id: "friendships.id",
    requesterId: "friendships.requester_id",
    addresseeId: "friendships.addressee_id",
    status: "friendships.status",
    createdAt: "friendships.created_at",
    updatedAt: "friendships.updated_at",
  },
  directMessages: {
    id: "direct_messages.id",
    senderId: "direct_messages.sender_id",
    recipientId: "direct_messages.recipient_id",
    content: "direct_messages.content",
    editedAt: "direct_messages.edited_at",
    createdAt: "direct_messages.created_at",
  },
  user: {
    id: "user.id",
    name: "user.name",
    email: "user.email",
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
      c.set("session", { id: "sess-1" });
      await next();
    }),
  };
});

import { chatBroker } from "../chat/chat.broker";
import { friendRoutes } from "./friends.routes";
import { friendsService } from "./friends.service";

function mockSelectChain(result: unknown[]) {
  const chain: Record<string, unknown> = {};
  chain.from = vi.fn().mockReturnValue(chain);
  chain.where = vi.fn().mockReturnValue(chain);
  chain.orderBy = vi.fn().mockReturnValue(chain);
  chain.limit = vi.fn().mockResolvedValue(result);
  // Allow awaiting directly after where/orderBy
  chain.then = (resolve: (val: unknown) => void) => resolve(result);
  return chain;
}

function mockInsertChain(result: unknown[]) {
  const chain: Record<string, unknown> = {};
  chain.values = vi.fn().mockReturnValue(chain);
  chain.returning = vi.fn().mockResolvedValue(result);
  return chain;
}

function mockUpdateChain(result: unknown[]) {
  const chain: Record<string, unknown> = {};
  chain.set = vi.fn().mockReturnValue(chain);
  chain.where = vi.fn().mockReturnValue(chain);
  chain.returning = vi.fn().mockResolvedValue(result);
  return chain;
}

function mockDeleteChain(result: unknown[] = []) {
  const chain: Record<string, unknown> = {};
  chain.where = vi.fn().mockReturnValue(chain);
  chain.returning = vi.fn().mockResolvedValue(result);
  chain.then = (resolve: (val: unknown) => void) => resolve(result);
  return chain;
}

describe("friendRoutes auth", () => {
  const app = new Hono().onError(errorHandler).route("/api/friends", friendRoutes);

  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.user = null;
  });

  it("returns 401 when unauthenticated", async () => {
    const res = await app.request("/api/friends");
    expect(res.status).toBe(401);
  });
});

describe("friendsService - Friendships", () => {
  const alice = { id: "u-alice", name: "Alice", email: "alice@example.com", image: null };
  const bob = { id: "u-bob", name: "Bob", email: "bob@example.com", image: null };
  const charlie = { id: "u-charlie", name: "Charlie", email: "charlie@example.com", image: null };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("listFriends categorizes accepted (with online status), incoming, outgoing, and blocked", async () => {
    const now = new Date();
    mockDb.select
      .mockReturnValueOnce(
        mockSelectChain([
          { id: 1, requesterId: alice.id, addresseeId: bob.id, status: "accepted", createdAt: now },
          {
            id: 2,
            requesterId: charlie.id,
            addresseeId: alice.id,
            status: "pending",
            createdAt: now,
          },
        ]),
      )
      .mockReturnValueOnce(mockSelectChain([bob, charlie]));

    vi.spyOn(chatBroker, "getOnlineUserIds").mockReturnValue(new Set([bob.id]));

    const result = await friendsService.listFriends(alice.id);
    expect(result.friends).toHaveLength(1);
    expect(result.friends[0]).toMatchObject({ friendshipId: 1, user: bob, online: true });
    expect(result.incoming).toHaveLength(1);
    expect(result.incoming[0]).toMatchObject({ friendshipId: 2, user: charlie });
    expect(result.outgoing).toHaveLength(0);
    expect(result.blocked).toHaveLength(0);
  });

  it("sendFriendRequest creates pending request and publishes friend:request to addressee", async () => {
    const now = new Date();
    const created = {
      id: 10,
      requesterId: alice.id,
      addresseeId: bob.id,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };

    mockDb.select
      .mockReturnValueOnce(mockSelectChain([bob])) // target lookup
      .mockReturnValueOnce(mockSelectChain([])) // existing friendship check
      .mockReturnValueOnce(mockSelectChain([alice])); // requester info

    mockDb.insert.mockReturnValueOnce(mockInsertChain([created]));
    const publishSpy = vi.spyOn(chatBroker, "publishToUser");

    const result = await friendsService.sendFriendRequest(alice.id, {
      identifier: "bob@example.com",
    });

    expect(result.friendship).toEqual(created);
    expect(publishSpy).toHaveBeenCalledWith(
      bob.id,
      "friend:request",
      expect.objectContaining({ friendshipId: 10, user: alice }),
    );
  });

  it("sendFriendRequest rejects self-request with BadRequestError", async () => {
    mockDb.select.mockReturnValueOnce(mockSelectChain([alice]));
    await expect(
      friendsService.sendFriendRequest(alice.id, { identifier: "alice@example.com" }),
    ).rejects.toThrow(BadRequestError);
  });

  it("sendFriendRequest rejects blocked relationship with ForbiddenError", async () => {
    mockDb.select
      .mockReturnValueOnce(mockSelectChain([bob]))
      .mockReturnValueOnce(
        mockSelectChain([
          { id: 5, requesterId: bob.id, addresseeId: alice.id, status: "blocked" },
        ]),
      );

    await expect(
      friendsService.sendFriendRequest(alice.id, { identifier: "Bob" }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("acceptFriendRequest allows addressee and publishes friend:updated to both users", async () => {
    const existing = {
      id: 10,
      requesterId: alice.id,
      addresseeId: bob.id,
      status: "pending",
    };
    const updated = { ...existing, status: "accepted" };

    mockDb.select.mockReturnValueOnce(mockSelectChain([existing]));
    mockDb.update.mockReturnValueOnce(mockUpdateChain([updated]));
    const publishSpy = vi.spyOn(chatBroker, "publishToUser");

    const result = await friendsService.acceptFriendRequest(bob.id, 10);
    expect(result.friendship.status).toBe("accepted");
    expect(publishSpy).toHaveBeenCalledWith(alice.id, "friend:updated", { friendship: updated });
    expect(publishSpy).toHaveBeenCalledWith(bob.id, "friend:updated", { friendship: updated });
  });

  it("acceptFriendRequest rejects non-addressee with ForbiddenError", async () => {
    mockDb.select.mockReturnValueOnce(
      mockSelectChain([
        { id: 10, requesterId: alice.id, addresseeId: bob.id, status: "pending" },
      ]),
    );

    await expect(friendsService.acceptFriendRequest(alice.id, 10)).rejects.toThrow(ForbiddenError);
  });

  it("removeFriendship deletes accepted friendship and notifies both users", async () => {
    mockDb.select.mockReturnValueOnce(
      mockSelectChain([
        { id: 10, requesterId: alice.id, addresseeId: bob.id, status: "accepted" },
      ]),
    );
    mockDb.delete.mockReturnValueOnce(mockDeleteChain([]));
    const publishSpy = vi.spyOn(chatBroker, "publishToUser");

    await friendsService.removeFriendship(alice.id, 10);
    expect(publishSpy).toHaveBeenCalledWith(alice.id, "friend:removed", { friendshipId: 10 });
    expect(publishSpy).toHaveBeenCalledWith(bob.id, "friend:removed", { friendshipId: 10 });
  });

  it("blockUser removes existing friendship and creates block record", async () => {
    const blockedRow = {
      id: 20,
      requesterId: alice.id,
      addresseeId: bob.id,
      status: "blocked",
    };

    mockDb.select
      .mockReturnValueOnce(mockSelectChain([{ id: bob.id }])) // target exists
      .mockReturnValueOnce(
        mockSelectChain([
          { id: 10, requesterId: alice.id, addresseeId: bob.id, status: "accepted" },
        ]),
      );
    mockDb.delete.mockReturnValueOnce(mockDeleteChain([]));
    mockDb.insert.mockReturnValueOnce(mockInsertChain([blockedRow]));
    const publishSpy = vi.spyOn(chatBroker, "publishToUser");

    const result = await friendsService.blockUser(alice.id, bob.id);
    expect(result.blocked).toEqual(blockedRow);
    expect(publishSpy).toHaveBeenCalledWith(alice.id, "friend:removed", { friendshipId: 10 });
    expect(publishSpy).toHaveBeenCalledWith(bob.id, "friend:removed", { friendshipId: 10 });
  });

  it("unblockUser throws NotFoundError if no block exists", async () => {
    mockDb.delete.mockReturnValueOnce(mockDeleteChain([]));
    await expect(friendsService.unblockUser(alice.id, bob.id)).rejects.toThrow(NotFoundError);
  });
});

describe("friendsService - Direct Messages", () => {
  const aliceId = "u-alice";
  const bobId = "u-bob";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sendDirectMessage rejects non-friends with ForbiddenError", async () => {
    mockDb.select.mockReturnValueOnce(mockSelectChain([]));
    await expect(
      friendsService.sendDirectMessage(aliceId, bobId, { content: "Hi!" }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("sendDirectMessage inserts DM and publishes dm:created to both users", async () => {
    const dm = {
      id: 101,
      senderId: aliceId,
      recipientId: bobId,
      content: "Hey Bob!",
      editedAt: null,
      createdAt: new Date(),
    };

    mockDb.select.mockReturnValueOnce(
      mockSelectChain([{ id: 1, requesterId: aliceId, addresseeId: bobId, status: "accepted" }]),
    );
    mockDb.insert.mockReturnValueOnce(mockInsertChain([dm]));
    const publishSpy = vi.spyOn(chatBroker, "publishToUser");

    const result = await friendsService.sendDirectMessage(aliceId, bobId, { content: "Hey Bob!" });
    expect(result.message).toEqual(dm);
    expect(publishSpy).toHaveBeenCalledWith(aliceId, "dm:created", dm);
    expect(publishSpy).toHaveBeenCalledWith(bobId, "dm:created", dm);
  });

  it("editDirectMessage allows sender and rejects other user with ForbiddenError", async () => {
    const existing = {
      id: 101,
      senderId: aliceId,
      recipientId: bobId,
      content: "Hey Bob!",
    };
    const updated = { ...existing, content: "Edited!", editedAt: new Date() };

    mockDb.select.mockReturnValueOnce(mockSelectChain([existing]));
    await expect(
      friendsService.editDirectMessage(bobId, 101, { content: "Hack" }),
    ).rejects.toThrow(ForbiddenError);

    mockDb.select.mockReturnValueOnce(mockSelectChain([existing]));
    mockDb.update.mockReturnValueOnce(mockUpdateChain([updated]));
    const publishSpy = vi.spyOn(chatBroker, "publishToUser");

    const result = await friendsService.editDirectMessage(aliceId, 101, { content: "Edited!" });
    expect(result.message.content).toBe("Edited!");
    expect(publishSpy).toHaveBeenCalledWith(aliceId, "dm:updated", updated);
    expect(publishSpy).toHaveBeenCalledWith(bobId, "dm:updated", updated);
  });

  it("deleteDirectMessage allows sender and publishes dm:deleted to both users", async () => {
    const existing = {
      id: 101,
      senderId: aliceId,
      recipientId: bobId,
      content: "Hey Bob!",
    };

    mockDb.select.mockReturnValueOnce(mockSelectChain([existing]));
    mockDb.delete.mockReturnValueOnce(mockDeleteChain([]));
    const publishSpy = vi.spyOn(chatBroker, "publishToUser");

    await friendsService.deleteDirectMessage(aliceId, 101);
    expect(publishSpy).toHaveBeenCalledWith(aliceId, "dm:deleted", {
      id: 101,
      senderId: aliceId,
      recipientId: bobId,
    });
    expect(publishSpy).toHaveBeenCalledWith(bobId, "dm:deleted", {
      id: 101,
      senderId: aliceId,
      recipientId: bobId,
    });
  });
});

describe("chatBroker user & server helpers", () => {
  it("publishToUser delivers events only to matching userId", () => {
    const aliceEvents: Array<{ event: string; data: unknown }> = [];
    const bobEvents: Array<{ event: string; data: unknown }> = [];

    const c1 = chatBroker.subscribe("u-alice-b", [1], (event, data) => {
      if (event !== "presence:updated") aliceEvents.push({ event, data });
    });
    const c2 = chatBroker.subscribe("u-bob-b", [1], (event, data) => {
      if (event !== "presence:updated") bobEvents.push({ event, data });
    });

    chatBroker.publishToUser("u-alice-b", "dm:created", { id: 1 });
    expect(aliceEvents).toHaveLength(1);
    expect(bobEvents).toHaveLength(0);

    chatBroker.removeServerFromUser("u-alice-b", 1);
    chatBroker.publishToServer(1, "message:created", { id: 2 });
    expect(aliceEvents).toHaveLength(1);
    expect(bobEvents).toHaveLength(1);

    chatBroker.unsubscribe(c1);
    chatBroker.unsubscribe(c2);
  });
});

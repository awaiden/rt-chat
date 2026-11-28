import { describe, expect, it } from "vite-plus/test";
import {
  blockUserSchema,
  createDmSchema,
  sendFriendRequestSchema,
  transferOwnershipSchema,
  updateChannelSchema,
  updateDmSchema,
  updateMemberRoleSchema,
  updateTaskSchema,
  updateUserProfileSchema,
} from "./schemas";

describe("updateTaskSchema", () => {
  it("rejects an empty object", () => {
    const result = updateTaskSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("accepts title only", () => {
    const result = updateTaskSchema.safeParse({ title: "Updated task" });
    expect(result.success).toBe(true);
  });

  it("accepts completed only (true or false)", () => {
    expect(updateTaskSchema.safeParse({ completed: true }).success).toBe(true);
    expect(updateTaskSchema.safeParse({ completed: false }).success).toBe(true);
  });

  it("accepts both title and completed", () => {
    const result = updateTaskSchema.safeParse({
      title: "Updated task",
      completed: true,
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty or whitespace-only title", () => {
    expect(updateTaskSchema.safeParse({ title: "   " }).success).toBe(false);
  });
});

describe("sendFriendRequestSchema", () => {
  it("trims and accepts a valid identifier", () => {
    const result = sendFriendRequestSchema.safeParse({ identifier: "  alice@example.com  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.identifier).toBe("alice@example.com");
    }
  });

  it("rejects empty or whitespace-only identifier", () => {
    expect(sendFriendRequestSchema.safeParse({ identifier: "" }).success).toBe(false);
    expect(sendFriendRequestSchema.safeParse({ identifier: "   " }).success).toBe(false);
  });
});

describe("blockUserSchema", () => {
  it("accepts a non-empty userId", () => {
    expect(blockUserSchema.safeParse({ userId: "user-123" }).success).toBe(true);
  });

  it("rejects empty or whitespace-only userId", () => {
    expect(blockUserSchema.safeParse({ userId: "" }).success).toBe(false);
    expect(blockUserSchema.safeParse({ userId: "   " }).success).toBe(false);
  });
});

describe("createDmSchema and updateDmSchema", () => {
  it("trims and accepts valid DM content", () => {
    const created = createDmSchema.safeParse({ content: "  hello!  " });
    expect(created.success).toBe(true);
    if (created.success) {
      expect(created.data.content).toBe("hello!");
    }
    expect(updateDmSchema.safeParse({ content: "edited" }).success).toBe(true);
  });

  it("rejects empty or over-limit DM content", () => {
    expect(createDmSchema.safeParse({ content: "   " }).success).toBe(false);
    expect(createDmSchema.safeParse({ content: "a".repeat(2001) }).success).toBe(false);
    expect(updateDmSchema.safeParse({ content: "" }).success).toBe(false);
    expect(updateDmSchema.safeParse({ content: "a".repeat(2001) }).success).toBe(false);
  });
});

describe("updateChannelSchema", () => {
  it("rejects an empty object", () => {
    expect(updateChannelSchema.safeParse({}).success).toBe(false);
  });

  it("normalizes name like createChannelSchema", () => {
    const result = updateChannelSchema.safeParse({ name: "  General Chat  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("general-chat");
    }
  });

  it("accepts topic only including empty string to clear", () => {
    expect(updateChannelSchema.safeParse({ topic: "New topic" }).success).toBe(true);
    expect(updateChannelSchema.safeParse({ topic: "" }).success).toBe(true);
  });

  it("rejects empty name or topic over 200 chars", () => {
    expect(updateChannelSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(updateChannelSchema.safeParse({ topic: "a".repeat(201) }).success).toBe(false);
  });
});

describe("updateMemberRoleSchema", () => {
  it("accepts admin and member", () => {
    expect(updateMemberRoleSchema.safeParse({ role: "admin" }).success).toBe(true);
    expect(updateMemberRoleSchema.safeParse({ role: "member" }).success).toBe(true);
  });

  it("rejects owner or unknown roles", () => {
    expect(updateMemberRoleSchema.safeParse({ role: "owner" }).success).toBe(false);
    expect(updateMemberRoleSchema.safeParse({ role: "moderator" }).success).toBe(false);
  });
});

describe("transferOwnershipSchema", () => {
  it("accepts non-empty newOwnerId", () => {
    expect(transferOwnershipSchema.safeParse({ newOwnerId: "user-456" }).success).toBe(true);
  });

  it("rejects empty or whitespace-only newOwnerId", () => {
    expect(transferOwnershipSchema.safeParse({ newOwnerId: "" }).success).toBe(false);
    expect(transferOwnershipSchema.safeParse({ newOwnerId: "   " }).success).toBe(false);
  });
});

describe("updateUserProfileSchema", () => {
  it("rejects an empty object", () => {
    expect(updateUserProfileSchema.safeParse({}).success).toBe(false);
  });

  it("accepts any single field", () => {
    expect(updateUserProfileSchema.safeParse({ bio: "Hello world" }).success).toBe(true);
    expect(updateUserProfileSchema.safeParse({ customStatus: "In a meeting" }).success).toBe(true);
    expect(updateUserProfileSchema.safeParse({ avatarColor: "#3b82f6" }).success).toBe(true);
  });

  it("rejects over-limit bio/customStatus or empty avatarColor", () => {
    expect(updateUserProfileSchema.safeParse({ bio: "a".repeat(301) }).success).toBe(false);
    expect(updateUserProfileSchema.safeParse({ customStatus: "a".repeat(101) }).success).toBe(false);
    expect(updateUserProfileSchema.safeParse({ avatarColor: "   " }).success).toBe(false);
  });
});

import { z } from "zod";

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120, "Max 120 characters"),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    completed: z.boolean().optional(),
  })
  .refine((data) => data.title !== undefined || data.completed !== undefined, {
    message: "At least one of title or completed must be provided",
  });

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const createServerSchema = z.object({
  name: z.string().trim().min(1, "Server name is required").max(60, "Max 60 characters"),
  iconColor: z.string().trim().min(1).optional(),
});

export const updateServerSchema = z
  .object({
    name: z.string().trim().min(1, "Server name is required").max(60, "Max 60 characters").optional(),
    iconColor: z.string().trim().min(1).optional(),
  })
  .refine((data) => data.name !== undefined || data.iconColor !== undefined, {
    message: "At least one of name or iconColor must be provided",
  });

export const joinServerSchema = z.object({
  inviteCode: z.string().trim().min(1, "Invite code is required"),
});

export const createChannelSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Channel name is required")
    .max(40, "Max 40 characters")
    .transform((val) => val.toLowerCase().replace(/\s+/g, "-")),
  topic: z.string().trim().max(200, "Max 200 characters").optional(),
});

export const createMessageSchema = z.object({
  content: z.string().trim().min(1, "Message cannot be empty").max(2000, "Max 2000 characters"),
});

export const updateMessageSchema = z.object({
  content: z.string().trim().min(1, "Message cannot be empty").max(2000, "Max 2000 characters"),
});

export type CreateServerInput = z.infer<typeof createServerSchema>;
export type UpdateServerInput = z.infer<typeof updateServerSchema>;
export type JoinServerInput = z.infer<typeof joinServerSchema>;
export type CreateChannelInput = z.infer<typeof createChannelSchema>;
export type CreateMessageInput = z.infer<typeof createMessageSchema>;
export type UpdateMessageInput = z.infer<typeof updateMessageSchema>;

export const sendFriendRequestSchema = z.object({
  identifier: z.string().trim().min(1, "Identifier is required"),
});

export const blockUserSchema = z.object({
  userId: z.string().trim().min(1, "User ID is required"),
});

export const createDmSchema = z.object({
  content: z.string().trim().min(1, "Message cannot be empty").max(2000, "Max 2000 characters"),
});

export const updateDmSchema = z.object({
  content: z.string().trim().min(1, "Message cannot be empty").max(2000, "Max 2000 characters"),
});

export const updateChannelSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Channel name is required")
      .max(40, "Max 40 characters")
      .transform((val) => val.toLowerCase().replace(/\s+/g, "-"))
      .optional(),
    topic: z.string().trim().max(200, "Max 200 characters").optional(),
  })
  .refine((data) => data.name !== undefined || data.topic !== undefined, {
    message: "At least one of name or topic must be provided",
  });

export const updateMemberRoleSchema = z.object({
  role: z.enum(["admin", "member"]),
});

export const transferOwnershipSchema = z.object({
  newOwnerId: z.string().trim().min(1, "New owner ID is required"),
});

export const updateUserProfileSchema = z
  .object({
    bio: z.string().trim().max(300, "Max 300 characters").optional(),
    customStatus: z.string().trim().max(100, "Max 100 characters").optional(),
    avatarColor: z.string().trim().min(1, "Avatar color cannot be empty").optional(),
  })
  .refine(
    (data) =>
      data.bio !== undefined || data.customStatus !== undefined || data.avatarColor !== undefined,
    {
      message: "At least one of bio, customStatus, or avatarColor must be provided",
    },
  );

export type SendFriendRequestInput = z.infer<typeof sendFriendRequestSchema>;
export type BlockUserInput = z.infer<typeof blockUserSchema>;
export type CreateDmInput = z.infer<typeof createDmSchema>;
export type UpdateDmInput = z.infer<typeof updateDmSchema>;
export type UpdateChannelInput = z.infer<typeof updateChannelSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type TransferOwnershipInput = z.infer<typeof transferOwnershipSchema>;
export type UpdateUserProfileInput = z.infer<typeof updateUserProfileSchema>;

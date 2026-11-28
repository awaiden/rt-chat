import { z } from "zod";

export const sendFriendRequestSchema = z.object({
  identifier: z.string().trim().min(1, "Email or username is required").max(255),
});

export const friendshipIdParamSchema = z.object({
  friendshipId: z.coerce.number().int().positive(),
});

export const blockUserSchema = z.object({
  userId: z.string().trim().min(1, "User ID is required"),
});

export const userIdParamSchema = z.object({
  userId: z.string().trim().min(1),
});

export const friendUserIdParamSchema = z.object({
  friendUserId: z.string().trim().min(1),
});

export const createDmSchema = z.object({
  content: z.string().trim().min(1, "Message cannot be empty").max(2000),
});

export const updateDmSchema = z.object({
  content: z.string().trim().min(1, "Message cannot be empty").max(2000),
});

export const dmMessageIdParamSchema = z.object({
  messageId: z.coerce.number().int().positive(),
});

export type SendFriendRequestInput = z.infer<typeof sendFriendRequestSchema>;
export type BlockUserInput = z.infer<typeof blockUserSchema>;
export type CreateDmInput = z.infer<typeof createDmSchema>;
export type UpdateDmInput = z.infer<typeof updateDmSchema>;

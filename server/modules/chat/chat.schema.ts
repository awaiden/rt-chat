import { z } from "zod";

export {
  createChannelSchema,
  createMessageSchema,
  createServerSchema,
  joinServerSchema,
  transferOwnershipSchema,
  updateChannelSchema,
  updateMemberRoleSchema,
  updateMessageSchema,
  updateServerSchema,
  type CreateChannelInput,
  type CreateMessageInput,
  type CreateServerInput,
  type JoinServerInput,
  type TransferOwnershipInput,
  type UpdateChannelInput,
  type UpdateMemberRoleInput,
  type UpdateMessageInput,
  type UpdateServerInput,
} from "../../../shared/schemas";

export const serverIdParamSchema = z.object({
  serverId: z.coerce.number().int().positive(),
});

export const serverMemberParamSchema = z.object({
  serverId: z.coerce.number().int().positive(),
  userId: z.string().trim().min(1),
});

export const channelIdParamSchema = z.object({
  channelId: z.coerce.number().int().positive(),
});

export const messageIdParamSchema = z.object({
  messageId: z.coerce.number().int().positive(),
});

export const listMessagesQuerySchema = z.object({
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;

import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import { chatBroker } from "./chat.broker";
import {
  channelIdParamSchema,
  createChannelSchema,
  createMessageSchema,
  createServerSchema,
  joinServerSchema,
  listMessagesQuerySchema,
  messageIdParamSchema,
  serverIdParamSchema,
  serverMemberParamSchema,
  transferOwnershipSchema,
  updateChannelSchema,
  updateMemberRoleSchema,
  updateMessageSchema,
  updateServerSchema,
} from "./chat.schema";
import { chatService } from "./chat.service";

export const chatRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/events", async (c) => {
    const user = c.get("user");
    const userServers = await chatService.listUserServers(user.id);
    const serverIds = userServers.map((s) => s.id);

    return streamSSE(c, async (stream) => {
      let aborted = false;
      const clientId = chatBroker.subscribe(user.id, serverIds, async (event, data) => {
        if (!aborted) {
          await stream.writeSSE({ event, data: JSON.stringify(data) });
        }
      });

      stream.onAbort(() => {
        aborted = true;
        chatBroker.unsubscribe(clientId);
      });

      await stream.writeSSE({ event: "connected", data: JSON.stringify({ userId: user.id }) });

      while (!aborted) {
        await stream.sleep(30_000);
        if (!aborted) {
          await stream.writeSSE({ event: "ping", data: "" });
        }
      }
    });
  })
  .get("/servers", async (c) => {
    const user = c.get("user");
    const servers = await chatService.listUserServers(user.id);
    return c.json({ servers });
  })
  .post("/servers", zValidator("json", createServerSchema), async (c) => {
    const user = c.get("user");
    const input = c.req.valid("json");
    const result = await chatService.createServer(user.id, input);
    return c.json(result, 201);
  })
  .post("/servers/join", zValidator("json", joinServerSchema), async (c) => {
    const user = c.get("user");
    const { inviteCode } = c.req.valid("json");
    const server = await chatService.joinServerByInviteCode(user.id, inviteCode);
    return c.json({ server });
  })
  .post("/servers/:serverId/leave", zValidator("param", serverIdParamSchema), async (c) => {
    const user = c.get("user");
    const { serverId } = c.req.valid("param");
    await chatService.leaveServer(user.id, serverId);
    return c.json({ ok: true });
  })
  .delete("/servers/:serverId", zValidator("param", serverIdParamSchema), async (c) => {
    const user = c.get("user");
    const { serverId } = c.req.valid("param");
    await chatService.deleteServer(user.id, serverId);
    return c.json({ ok: true });
  })
  .get("/servers/:serverId/channels", zValidator("param", serverIdParamSchema), async (c) => {
    const user = c.get("user");
    const { serverId } = c.req.valid("param");
    const channels = await chatService.listChannels(user.id, serverId);
    return c.json({ channels });
  })
  .post(
    "/servers/:serverId/channels",
    zValidator("param", serverIdParamSchema),
    zValidator("json", createChannelSchema),
    async (c) => {
      const user = c.get("user");
      const { serverId } = c.req.valid("param");
      const input = c.req.valid("json");
      const channel = await chatService.createChannel(user.id, serverId, input);
      return c.json({ channel }, 201);
    },
  )
  .delete("/channels/:channelId", zValidator("param", channelIdParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId } = c.req.valid("param");
    await chatService.deleteChannel(user.id, channelId);
    return c.json({ ok: true });
  })
  .get(
    "/channels/:channelId/messages",
    zValidator("param", channelIdParamSchema),
    zValidator("query", listMessagesQuerySchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const query = c.req.valid("query");
      const result = await chatService.listMessages(user.id, channelId, query);
      return c.json(result);
    },
  )
  .post(
    "/channels/:channelId/messages",
    zValidator("param", channelIdParamSchema),
    zValidator("json", createMessageSchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const input = c.req.valid("json");
      const message = await chatService.sendMessage(user.id, channelId, input);
      return c.json({ message }, 201);
    },
  )
  .patch(
    "/messages/:messageId",
    zValidator("param", messageIdParamSchema),
    zValidator("json", updateMessageSchema),
    async (c) => {
      const user = c.get("user");
      const { messageId } = c.req.valid("param");
      const input = c.req.valid("json");
      const message = await chatService.editMessage(user.id, messageId, input);
      return c.json({ message });
    },
  )
  .delete("/messages/:messageId", zValidator("param", messageIdParamSchema), async (c) => {
    const user = c.get("user");
    const { messageId } = c.req.valid("param");
    await chatService.deleteMessage(user.id, messageId);
    return c.json({ ok: true });
  })
  .get("/servers/:serverId/members", zValidator("param", serverIdParamSchema), async (c) => {
    const user = c.get("user");
    const { serverId } = c.req.valid("param");
    const members = await chatService.listMembers(user.id, serverId);
    return c.json({ members });
  })
  .patch(
    "/servers/:serverId",
    zValidator("param", serverIdParamSchema),
    zValidator("json", updateServerSchema),
    async (c) => {
      const user = c.get("user");
      const { serverId } = c.req.valid("param");
      const input = c.req.valid("json");
      const server = await chatService.updateServer(user.id, serverId, input);
      return c.json({ server });
    },
  )
  .post("/servers/:serverId/invite", zValidator("param", serverIdParamSchema), async (c) => {
    const user = c.get("user");
    const { serverId } = c.req.valid("param");
    const server = await chatService.regenerateInviteCode(user.id, serverId);
    return c.json({ server });
  })
  .patch(
    "/channels/:channelId",
    zValidator("param", channelIdParamSchema),
    zValidator("json", updateChannelSchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const input = c.req.valid("json");
      const channel = await chatService.updateChannel(user.id, channelId, input);
      return c.json({ channel });
    },
  )
  .patch(
    "/servers/:serverId/members/:userId/role",
    zValidator("param", serverMemberParamSchema),
    zValidator("json", updateMemberRoleSchema),
    async (c) => {
      const user = c.get("user");
      const { serverId, userId } = c.req.valid("param");
      const input = c.req.valid("json");
      const member = await chatService.updateMemberRole(user.id, serverId, userId, input);
      return c.json({ member });
    },
  )
  .delete(
    "/servers/:serverId/members/:userId",
    zValidator("param", serverMemberParamSchema),
    async (c) => {
      const user = c.get("user");
      const { serverId, userId } = c.req.valid("param");
      await chatService.kickMember(user.id, serverId, userId);
      return c.json({ ok: true });
    },
  )
  .post(
    "/servers/:serverId/transfer-ownership",
    zValidator("param", serverIdParamSchema),
    zValidator("json", transferOwnershipSchema),
    async (c) => {
      const user = c.get("user");
      const { serverId } = c.req.valid("param");
      const { newOwnerId } = c.req.valid("json");
      const server = await chatService.transferOwnership(user.id, serverId, newOwnerId);
      return c.json({ server });
    },
  );

import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import {
  blockUserSchema,
  createDmSchema,
  dmMessageIdParamSchema,
  friendshipIdParamSchema,
  friendUserIdParamSchema,
  sendFriendRequestSchema,
  updateDmSchema,
  userIdParamSchema,
} from "./friends.schema";
import { friendsService } from "./friends.service";

export const friendRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/", async (c) => {
    const user = c.get("user");
    const result = await friendsService.listFriends(user.id);
    return c.json(result);
  })
  .post("/requests", zValidator("json", sendFriendRequestSchema), async (c) => {
    const user = c.get("user");
    const input = c.req.valid("json");
    const result = await friendsService.sendFriendRequest(user.id, input);
    return c.json(result, 201);
  })
  .post(
    "/requests/:friendshipId/accept",
    zValidator("param", friendshipIdParamSchema),
    async (c) => {
      const user = c.get("user");
      const { friendshipId } = c.req.valid("param");
      const result = await friendsService.acceptFriendRequest(user.id, friendshipId);
      return c.json(result);
    },
  )
  .post(
    "/requests/:friendshipId/decline",
    zValidator("param", friendshipIdParamSchema),
    async (c) => {
      const user = c.get("user");
      const { friendshipId } = c.req.valid("param");
      await friendsService.declineFriendRequest(user.id, friendshipId);
      return c.json({ ok: true });
    },
  )
  .post("/block", zValidator("json", blockUserSchema), async (c) => {
    const user = c.get("user");
    const { userId } = c.req.valid("json");
    const result = await friendsService.blockUser(user.id, userId);
    return c.json(result, 201);
  })
  .delete("/block/:userId", zValidator("param", userIdParamSchema), async (c) => {
    const user = c.get("user");
    const { userId } = c.req.valid("param");
    await friendsService.unblockUser(user.id, userId);
    return c.json({ ok: true });
  })
  .get("/dms", async (c) => {
    const user = c.get("user");
    const result = await friendsService.listDmThreads(user.id);
    return c.json(result);
  })
  .patch(
    "/messages/:messageId",
    zValidator("param", dmMessageIdParamSchema),
    zValidator("json", updateDmSchema),
    async (c) => {
      const user = c.get("user");
      const { messageId } = c.req.valid("param");
      const input = c.req.valid("json");
      const result = await friendsService.editDirectMessage(user.id, messageId, input);
      return c.json(result);
    },
  )
  .delete("/messages/:messageId", zValidator("param", dmMessageIdParamSchema), async (c) => {
    const user = c.get("user");
    const { messageId } = c.req.valid("param");
    await friendsService.deleteDirectMessage(user.id, messageId);
    return c.json({ ok: true });
  })
  .get("/:friendUserId/messages", zValidator("param", friendUserIdParamSchema), async (c) => {
    const user = c.get("user");
    const { friendUserId } = c.req.valid("param");
    const result = await friendsService.listDirectMessages(user.id, friendUserId);
    return c.json(result);
  })
  .post(
    "/:friendUserId/messages",
    zValidator("param", friendUserIdParamSchema),
    zValidator("json", createDmSchema),
    async (c) => {
      const user = c.get("user");
      const { friendUserId } = c.req.valid("param");
      const input = c.req.valid("json");
      const result = await friendsService.sendDirectMessage(user.id, friendUserId, input);
      return c.json(result, 201);
    },
  )
  .delete("/:friendshipId", zValidator("param", friendshipIdParamSchema), async (c) => {
    const user = c.get("user");
    const { friendshipId } = c.req.valid("param");
    await friendsService.removeFriendship(user.id, friendshipId);
    return c.json({ ok: true });
  });

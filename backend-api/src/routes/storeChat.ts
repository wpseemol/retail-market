import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma.js";
import { rateLimit } from "../lib/rateLimit.js";
import { recordHeartbeat, signChatTicket, storePresence, CHAT_WS_PATH } from "../lib/chatSocket.js";
import {
  CHAT_PAGE_SIZE,
  chatInclude,
  markChatRead,
  postChatMessage,
  resolveChatAccess,
  toPublicChat,
  toPublicChatMessage,
  userStoreId,
} from "../lib/storeChat.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { parseBigIntId } from "../utils/ids.js";
import {
  chatAsQuerySchema,
  chatListQuerySchema,
  chatThreadQuerySchema,
  sendChatSchema,
  startChatSchema,
  storeSlugParamSchema,
  wsTicketSchema,
} from "../validators/storeChat.js";

/**
 * Customer ↔ store chat. One router serves both sides:
 * the storefront calls it as `as=customer`, the dashboard as `as=store` (owner / helper only).
 * Real-time pushes go over `/ws/chat`; every endpoint here also works for plain polling.
 */
export const storeChatRouter = Router();

const byUser = (req: Request) => req.auth?.userId.toString() ?? "anon";

const startLimiter = rateLimit({
  name: "STORE_CHAT_START",
  max: 20,
  windowMs: 60 * 60 * 1000,
  message: "You have started a lot of chats. Please wait a while.",
  key: byUser,
});
const sendLimiter = rateLimit({
  name: "STORE_CHAT_SEND",
  max: 60,
  windowMs: 5 * 60 * 1000,
  message: "You are sending messages too quickly. Please slow down.",
  key: byUser,
});
const ticketLimiter = rateLimit({
  name: "STORE_CHAT_TICKET",
  max: 60,
  windowMs: 10 * 60 * 1000,
  message: "Too many connection attempts. Please wait a moment.",
  key: byUser,
});
const statusLimiter = rateLimit({
  name: "STORE_CHAT_STATUS",
  max: 120,
  windowMs: 60 * 1000,
  message: "Too many requests. Please slow down.",
});

function validationError(res: Response, error: { flatten: () => { fieldErrors: unknown } }, message = "Validation failed") {
  return res.status(400).json({ message, errors: error.flatten().fieldErrors });
}

/** Public: is this store's team online right now? Lets the store page show the badge without a login. */
storeChatRouter.get(
  "/stores/:slug",
  statusLimiter,
  asyncHandler(async (req, res) => {
    const params = storeSlugParamSchema.safeParse(req.params);
    if (!params.success) return validationError(res, params.error, "Invalid store");
    const store = await prisma.vendor.findFirst({
      where: { slug: params.data.slug, status: "active", deleted_at: null },
      select: { id: true, shop_name: true, slug: true },
    });
    if (!store) return res.status(404).json({ message: "Store not found" });
    const presence = await storePresence(store.id);
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      store: { id: store.id.toString(), name: store.shop_name, slug: store.slug },
      ...presence,
    });
  }),
);

storeChatRouter.use(requireAuth);

/** Resolve the store for `as=store`; shoppers (and staff without a store) get 403. */
async function requireStoreSide(req: Request, res: Response) {
  const vendorId = await userStoreId(req.auth!.userId);
  if (!vendorId) {
    res.status(403).json({ message: "Only store owners and helpers can use the store inbox", code: "NOT_STORE_MEMBER" });
    return null;
  }
  return vendorId;
}

storeChatRouter.post(
  "/ws-ticket",
  ticketLimiter,
  asyncHandler(async (req, res) => {
    const parsed = wsTicketSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(res, parsed.error);
    if (parsed.data.as === "store" && !(await requireStoreSide(req, res))) return;
    return res.json({
      ticket: signChatTicket(req.auth!.userId, parsed.data.as),
      path: CHAT_WS_PATH,
      expires_in: 60,
    });
  }),
);

/** Keeps a store online when the host blocks WebSockets (dashboard pings every ~30 s). */
storeChatRouter.post(
  "/heartbeat",
  ticketLimiter,
  asyncHandler(async (req, res) => {
    if (!(await requireStoreSide(req, res))) return;
    recordHeartbeat(req.auth!.userId);
    return res.json({ ok: true });
  }),
);

storeChatRouter.get(
  "/unread-count",
  asyncHandler(async (req, res) => {
    const parsed = chatAsQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error, "Invalid query");
    if (parsed.data.as === "store") {
      const vendorId = await userStoreId(req.auth!.userId);
      if (!vendorId) return res.json({ unread_count: 0 });
      const unread_count = await prisma.storeChat.count({
        where: { vendor_id: vendorId, store_unread: { gt: 0 } },
      });
      return res.json({ unread_count });
    }
    const unread_count = await prisma.storeChat.count({
      where: { customer_id: req.auth!.userId, customer_unread: { gt: 0 } },
    });
    return res.json({ unread_count });
  }),
);

storeChatRouter.get(
  "/conversations",
  asyncHandler(async (req, res) => {
    const parsed = chatListQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error, "Invalid query");
    const { as, limit } = parsed.data;

    if (as === "store") {
      const vendorId = await requireStoreSide(req, res);
      if (!vendorId) return;
      const rows = await prisma.storeChat.findMany({
        where: { vendor_id: vendorId },
        orderBy: { last_message_at: "desc" },
        take: limit,
        include: chatInclude,
      });
      const unread = rows.reduce((n, c) => n + (c.store_unread > 0 ? 1 : 0), 0);
      return res.json({ chats: rows.map((c) => toPublicChat(c, "store")), unread_count: unread });
    }

    const rows = await prisma.storeChat.findMany({
      where: { customer_id: req.auth!.userId },
      orderBy: { last_message_at: "desc" },
      take: limit,
      include: chatInclude,
    });
    const presence = await Promise.all(rows.map((c) => storePresence(c.vendor_id)));
    return res.json({
      chats: rows.map((c, i) => toPublicChat(c, "customer", presence[i])),
      unread_count: rows.reduce((n, c) => n + (c.customer_unread > 0 ? 1 : 0), 0),
    });
  }),
);

/** Customer starts (or continues) a chat with a store. */
storeChatRouter.post(
  "/conversations",
  startLimiter,
  asyncHandler(async (req, res) => {
    const parsed = startChatSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);

    const store = await prisma.vendor.findFirst({
      where: { slug: parsed.data.store_slug, status: "active", deleted_at: null },
      select: { id: true, user_id: true, shop_name: true },
    });
    if (!store) return res.status(404).json({ message: "Store not found", code: "STORE_NOT_FOUND" });

    const ownStore = await userStoreId(req.auth!.userId);
    if (ownStore === store.id) {
      return res.status(400).json({ message: "You cannot chat with your own store", code: "OWN_STORE" });
    }

    const chat = await prisma.storeChat.upsert({
      where: { vendor_id_customer_id: { vendor_id: store.id, customer_id: req.auth!.userId } },
      create: { vendor_id: store.id, customer_id: req.auth!.userId },
      update: {},
    });

    const user = req.auth!.user;
    const message = await postChatMessage({
      chat,
      side: "customer",
      senderId: req.auth!.userId,
      body: parsed.data.message,
      senderName: `${user.first_name} ${user.last_name}`.trim(),
      storeName: store.shop_name,
    });

    const full = await prisma.storeChat.findUniqueOrThrow({ where: { id: chat.id }, include: chatInclude });
    const presence = await storePresence(store.id);
    return res.status(201).json({ chat: toPublicChat(full, "customer", presence), message });
  }),
);

storeChatRouter.get(
  "/conversations/:id",
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Conversation not found" });
    const parsed = chatThreadQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error, "Invalid query");
    const { as, after } = parsed.data;

    const access = await resolveChatAccess(id, req.auth!.userId, as);
    if (!access) return res.status(404).json({ message: "Conversation not found" });
    const { chat, side } = access;

    const messages = await prisma.storeChatMessage.findMany({
      where: { chat_id: chat.id, ...(after ? { id: { gt: BigInt(after) } } : {}) },
      orderBy: { id: after ? "asc" : "desc" },
      take: CHAT_PAGE_SIZE,
    });
    if (!after) messages.reverse();

    await markChatRead(chat, side);
    const presence = side === "customer" ? await storePresence(chat.vendor_id) : undefined;
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      chat: toPublicChat({ ...chat, ...(side === "customer" ? { customer_unread: 0 } : { store_unread: 0 }) }, side, presence),
      messages: messages.map(toPublicChatMessage),
    });
  }),
);

storeChatRouter.post(
  "/conversations/:id/messages",
  sendLimiter,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Conversation not found" });
    const as = chatAsQuerySchema.safeParse(req.query);
    if (!as.success) return validationError(res, as.error, "Invalid query");
    const parsed = sendChatSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);

    const access = await resolveChatAccess(id, req.auth!.userId, as.data.as);
    if (!access) return res.status(404).json({ message: "Conversation not found" });
    const { chat, side } = access;

    const user = req.auth!.user;
    const message = await postChatMessage({
      chat,
      side,
      senderId: req.auth!.userId,
      body: parsed.data.body,
      senderName: `${user.first_name} ${user.last_name}`.trim(),
      storeName: chat.vendor.shop_name,
    });
    return res.status(201).json({ message });
  }),
);

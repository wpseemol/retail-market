import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma.js";
import { rateLimit } from "../lib/rateLimit.js";
import { chatRecipientIds, emitToUsers, recordHeartbeat, signChatTicket, storePresence, CHAT_WS_PATH } from "../lib/chatSocket.js";
import type { Prisma } from "@prisma/client";
import {
  CHAT_PAGE_SIZE,
  chatInclude,
  chatScopeFor,
  hiddenFromCustomer,
  isChatOversight,
  markChatRead,
  messageInclude,
  postChatMessage,
  previewText,
  resolveChatAccess,
  toPublicChat,
  toPublicChatMessage,
  userStoreId,
} from "../lib/storeChat.js";
import { requireAuth } from "../middleware/auth.js";
import { notifyUsers } from "../lib/notifications.js";
import { toPublicMedia } from "../lib/user.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { parseBigIntId } from "../utils/ids.js";
import {
  chatAsQuerySchema,
  chatListQuerySchema,
  chatThreadQuerySchema,
  directChatSchema,
  directTargetsQuerySchema,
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

/** Public: are the support moderators online right now? (badge on the "new chat" dialog) */
storeChatRouter.get(
  "/support",
  statusLimiter,
  asyncHandler(async (_req, res) => {
    const presence = await storePresence(null);
    res.setHeader("Cache-Control", "no-store");
    return res.json(presence);
  }),
);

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

/**
 * Resolve what `as=store` means for this user: their store's chats, or the platform chats
 * (moderators). Shoppers and other staff get 403.
 */
async function requireStoreSide(req: Request, res: Response) {
  const scope = await chatScopeFor(req.auth!.userId, req.auth!.user.role);
  if (!scope) {
    res.status(403).json({
      message: "Only store owners, store helpers, moderators, admins and super admins can use the chat inbox",
      code: "NOT_STORE_MEMBER",
    });
    return null;
  }
  return scope;
}

type Scope = NonNullable<Awaited<ReturnType<typeof chatScopeFor>>>;

/** Chats the user can open: super admin / admin → every chat, store team → their store, moderator → platform chats. */
function scopeWhere(scope: Scope): Prisma.StoreChatWhereInput {
  if (scope.kind === "all") return {};
  // Chats the shopper deleted (closed) are only for admins / super admins.
  return scope.kind === "store" ? { vendor_id: scope.vendorId, closed: false } : { vendor_id: null, closed: false };
}

/** Chats that count toward the user's own unread badge (platform staff only count their own store). */
function unreadWhere(scope: Scope): Prisma.StoreChatWhereInput {
  if (scope.kind === "all") return scope.ownVendorId ? { vendor_id: scope.ownVendorId, closed: false } : { id: BigInt(0) };
  return scopeWhere(scope);
}

/** `true` when a super admin / admin looks at a chat that is not their own store's. */
function isOversight(scope: Scope, chat: { vendor_id: bigint | null }) {
  return scope.kind === "all" && (chat.vendor_id === null || chat.vendor_id !== scope.ownVendorId);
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
      const scope = await chatScopeFor(req.auth!.userId, req.auth!.user.role);
      if (!scope) return res.json({ unread_count: 0 });
      const [teamUnread, supportUnread] = await Promise.all([
        prisma.storeChat.count({ where: { ...unreadWhere(scope), store_unread: { gt: 0 } } }),
        // A store owner can also be written to by website support (a support chat where they are the "shopper").
        scope.kind === "store"
          ? prisma.storeChat.count({
              where: { vendor_id: null, customer_id: req.auth!.userId, customer_unread: { gt: 0 } },
            })
          : 0,
      ]);
      return res.json({ unread_count: teamUnread + supportUnread });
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
      const scope = await requireStoreSide(req, res);
      if (!scope) return;
      const rows = await prisma.storeChat.findMany({
        where: scopeWhere(scope),
        orderBy: { last_message_at: "desc" },
        take: limit,
        include: chatInclude,
      });
      const publicChats = rows.map((c) => toPublicChat(c, "store", undefined, isOversight(scope, c)));
      const unread = publicChats.reduce((n, c) => n + (c.unread > 0 ? 1 : 0), 0);
      return res.json({ chats: publicChats, unread_count: unread });
    }

    const rows = (
      await prisma.storeChat.findMany({
        where: { customer_id: req.auth!.userId },
        orderBy: { last_message_at: "desc" },
        take: limit,
        include: chatInclude,
      })
    ).filter((c) => !hiddenFromCustomer(c));
    const presence = await Promise.all(rows.map((c) => storePresence(c.vendor_id)));
    return res.json({
      chats: rows.map((c, i) => toPublicChat(c, "customer", presence[i])),
      unread_count: rows.reduce((n, c) => n + (c.customer_unread > 0 ? 1 : 0), 0),
    });
  }),
);

/**
 * Customer starts (or continues) a chat. The server picks who answers:
 * a product → the store that sells it; no product → the support moderators.
 */
storeChatRouter.post(
  "/conversations",
  startLimiter,
  asyncHandler(async (req, res) => {
    const parsed = startChatSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);

    const { store_slug, product_id } = parsed.data;

    const product = product_id
      ? await prisma.product.findFirst({
          where: { id: BigInt(product_id), status: "active", deleted_at: null },
          select: { id: true, name: true, slug: true, vendor: { select: { id: true, slug: true, shop_name: true, status: true, deleted_at: true } } },
        })
      : null;
    if (product_id && !product) {
      return res.status(404).json({ message: "Product not found", code: "PRODUCT_NOT_FOUND" });
    }
    const productStore = product?.vendor && product.vendor.status === "active" && !product.vendor.deleted_at ? product.vendor : null;
    if (product && store_slug && productStore?.slug !== store_slug) {
      return res.status(400).json({ message: "This product does not belong to that store", code: "PRODUCT_STORE_MISMATCH" });
    }

    const store =
      productStore ??
      (store_slug && !product
        ? await prisma.vendor.findFirst({
            where: { slug: store_slug, status: "active", deleted_at: null },
            select: { id: true, slug: true, shop_name: true, status: true, deleted_at: true },
          })
        : null);
    if (store_slug && !product && !store) {
      return res.status(404).json({ message: "Store not found", code: "STORE_NOT_FOUND" });
    }

    const customerId = req.auth!.userId;
    if (store) {
      const ownStore = await userStoreId(customerId);
      if (ownStore === store.id) {
        return res.status(400).json({ message: "You cannot chat with your own store", code: "OWN_STORE" });
      }
    }

    // Store chat: one per (store, customer). Platform chat: one per customer (NULL does not
    // collide in the unique index, so look it up by hand).
    const productData = product ? { product_id: product.id } : {};
    const existing = await prisma.storeChat.findFirst({
      where: { vendor_id: store ? store.id : null, customer_id: customerId },
    });
    const chat = existing
      ? product
        ? await prisma.storeChat.update({ where: { id: existing.id }, data: productData })
        : existing
      : await prisma.storeChat.create({
          data: { vendor_id: store ? store.id : null, customer_id: customerId, ...productData },
        });

    // The first question about a product carries that product's card (photo, price, link), so the
    // team sees exactly what it is about even after the chat moves on to another product.
    const newProduct = product && (!existing || existing.product_id !== product.id || hiddenFromCustomer(existing));

    const user = req.auth!.user;
    const message = await postChatMessage({
      chat,
      productId: newProduct ? product.id : undefined,
      side: "customer",
      senderId: req.auth!.userId,
      body: parsed.data.message,
      senderName: `${user.first_name} ${user.last_name}`.trim(),
      storeName: store ? store.shop_name : "Support team",
    });

    const full = await prisma.storeChat.findUniqueOrThrow({ where: { id: chat.id }, include: chatInclude });
    const presence = await storePresence(store ? store.id : null);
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

    const access = await resolveChatAccess(id, req.auth!.userId, as, req.auth!.role);
    if (!access) return res.status(404).json({ message: "Conversation not found" });
    const { chat, side, member } = access;

    const messages = await prisma.storeChatMessage.findMany({
      where: {
        chat_id: chat.id,
        ...(after ? { id: { gt: BigInt(after) } } : {}),
        // A shopper never sees what came before they deleted the chat.
        ...(side === "customer" && chat.customer_deleted_at ? { created_at: { gt: chat.customer_deleted_at } } : {}),
      },
      orderBy: { id: after ? "asc" : "desc" },
      take: CHAT_PAGE_SIZE,
      include: messageInclude,
    });
    if (!after) messages.reverse();

    // Platform staff peeking at someone else's chat must not clear the team's unread badge.
    if (member) await markChatRead(chat, side);
    const presence = side === "customer" ? await storePresence(chat.vendor_id) : undefined;
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      chat: toPublicChat(
        { ...chat, ...(!member ? {} : side === "customer" ? { customer_unread: 0 } : { store_unread: 0 }) },
        side,
        presence,
        !member,
      ),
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

    const access = await resolveChatAccess(id, req.auth!.userId, as.data.as, req.auth!.role);
    if (!access) return res.status(404).json({ message: "Conversation not found" });
    const { chat, side, member } = access;
    // The shopper deleted the conversation: it is closed until they write again.
    if (side === "store" && hiddenFromCustomer(chat)) {
      return res.status(409).json({
        message: "The shopper deleted this conversation, so it is closed. You can reply again if they write to you.",
        code: "CHAT_CLOSED",
      });
    }
    // Website support: anyone answering a support chat, or a super admin / admin answering a store's
    // chat without being on that store's team. The shopper sees these with a "Website support" badge.
    const staff = side === "store" && (chat.vendor_id === null || !member);

    // A shopper can bring up another product mid-chat: it appears as a card in the conversation.
    // In a store chat it must be one of that store's products (platform chats accept any).
    let productId: bigint | undefined;
    if (parsed.data.product_id) {
      if (side !== "customer") {
        return res.status(400).json({ message: "Only shoppers can attach a product", code: "PRODUCT_NOT_ALLOWED" });
      }
      const product = await prisma.product.findFirst({
        where: { id: BigInt(parsed.data.product_id), status: "active", deleted_at: null },
        select: { id: true, vendor_id: true },
      });
      if (!product) return res.status(404).json({ message: "Product not found", code: "PRODUCT_NOT_FOUND" });
      if (chat.vendor_id !== null && product.vendor_id !== chat.vendor_id) {
        return res.status(400).json({
          message: "This product is sold by another store. Start a chat with that store instead.",
          code: "PRODUCT_STORE_MISMATCH",
        });
      }
      productId = product.id;
    }

    const user = req.auth!.user;
    const message = await postChatMessage({
      chat,
      side,
      productId,
      senderId: req.auth!.userId,
      body: parsed.data.body,
      staff,
      senderName: `${user.first_name} ${user.last_name}`.trim(),
      storeName: chat.vendor?.shop_name ?? "Support team",
    });
    return res.status(201).json({ message });
  }),
);

/** Super admins and admins can write first to a shopper or a store owner. */
function requireOversight(req: Request, res: Response) {
  if (isChatOversight(req.auth!.role)) return true;
  res.status(403).json({ message: "Only super admins and admins can message users directly", code: "FORBIDDEN" });
  return false;
}

const DIRECT_ROLES = ["customer", "vendor"] as const;

/** People website support can message: shoppers and store people (search by name, email, phone or shop name). */
storeChatRouter.get(
  "/direct/targets",
  statusLimiter,
  asyncHandler(async (req, res) => {
    if (!requireOversight(req, res)) return;
    const parsed = directTargetsQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error, "Invalid query");
    const q = parsed.data.q ?? "";
    if (q.length < 2) return res.json({ users: [] });

    const users = await prisma.user.findMany({
      where: {
        id: { not: req.auth!.userId },
        role: { in: [...DIRECT_ROLES] },
        status: "active",
        deleted_at: null,
        OR: [
          { first_name: { contains: q } },
          { last_name: { contains: q } },
          { email: { contains: q } },
          { phone: { contains: q } },
          { username: { contains: q } },
          { vendorProfile: { is: { shop_name: { contains: q }, deleted_at: null } } },
        ],
      },
      orderBy: { first_name: "asc" },
      take: 12,
      select: {
        id: true,
        first_name: true,
        last_name: true,
        email: true,
        phone: true,
        role: true,
        avatar: true,
        avatar_preset: true,
        vendorProfile: { select: { shop_name: true } },
      },
    });
    return res.json({
      users: users.map((u) => ({
        id: u.id.toString(),
        name: `${u.first_name} ${u.last_name}`.trim(),
        email: u.email,
        phone: u.phone,
        role: u.role,
        avatar: toPublicMedia(u.avatar),
        avatar_preset: u.avatar_preset,
        store_name: u.vendorProfile?.shop_name ?? null,
      })),
    });
  }),
);

/**
 * Website support writes first. It lands in that person's support chat (the one shoppers start with
 * "Message support"), marked as website support. Shoppers read it under Messages; a store owner
 * under Customer chats → Website support.
 */
storeChatRouter.post(
  "/direct",
  sendLimiter,
  asyncHandler(async (req, res) => {
    if (!requireOversight(req, res)) return;
    const parsed = directChatSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);

    const targetId = BigInt(parsed.data.user_id);
    if (targetId === req.auth!.userId) {
      return res.status(400).json({ message: "You cannot message yourself", code: "OWN_ACCOUNT" });
    }
    const target = await prisma.user.findFirst({
      where: { id: targetId, role: { in: [...DIRECT_ROLES] }, status: "active", deleted_at: null },
      select: { id: true, role: true },
    });
    if (!target) {
      return res.status(404).json({ message: "Only active shoppers and store owners can be messaged", code: "USER_NOT_FOUND" });
    }

    const existing = await prisma.storeChat.findFirst({ where: { vendor_id: null, customer_id: target.id } });
    const chat = existing ?? (await prisma.storeChat.create({ data: { vendor_id: null, customer_id: target.id } }));

    const user = req.auth!.user;
    const message = await postChatMessage({
      chat,
      side: "store",
      staff: true,
      senderId: req.auth!.userId,
      body: parsed.data.message,
      senderName: `${user.first_name} ${user.last_name}`.trim(),
      storeName: "Niyenin support",
    });
    // Store owners work in the dashboard, so ring their bell (shoppers see the badge on the storefront).
    if (target.role === "vendor") {
      await notifyUsers([target.id], {
        type: "store_chat",
        title: "New message from Niyenin support",
        body: previewText(parsed.data.message, 160),
        link: `/chats?c=${chat.id.toString()}`,
      }).catch(() => undefined);
    }

    const full = await prisma.storeChat.findUniqueOrThrow({ where: { id: chat.id }, include: chatInclude });
    return res.status(201).json({ chat: toPublicChat(full, "store", undefined, true), message });
  }),
);

/** The shopper deletes (hides) a chat. The store and staff keep it; the super admin's retention removes it for good. */
storeChatRouter.delete(
  "/conversations/:id",
  sendLimiter,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Conversation not found" });
    const access = await resolveChatAccess(id, req.auth!.userId, "customer", req.auth!.role);
    if (!access) return res.status(404).json({ message: "Conversation not found" });
    await prisma.storeChat.update({
      where: { id },
      data: { customer_deleted_at: new Date(), customer_unread: 0, closed: true },
    });
    // Tell the store team (and staff) live that the conversation is now closed.
    emitToUsers(await chatRecipientIds(access.chat.vendor_id), { type: "closed", chat_id: id.toString() }, "store");
    return res.json({ message: "Conversation deleted" });
  }),
);

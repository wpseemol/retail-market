import type { Prisma, StoreChat, StoreChatMessage } from "@prisma/client";
import { prisma } from "./prisma.js";
import { toPublicMedia } from "./user.js";
import { notifyUsers } from "./notifications.js";
import { chatRecipientIds, emitToChatCustomer, emitToUsers, PLATFORM_CHAT_ID, storeMemberIds, storePresence, type ChatSide } from "./chatSocket.js";

export const CHAT_PAGE_SIZE = 100;

export function previewText(body: string, max = 140) {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** What a product card inside a chat needs: name, photo, price and the slug for the link. */
export const messageProductSelect = {
  id: true,
  name: true,
  name_bn: true,
  slug: true,
  price: true,
  compare_at_price: true,
  thumbnail: true,
} satisfies Prisma.ProductSelect;

/** Query fragment: load each message together with its product card (if any). */
export const messageInclude = { product: { select: messageProductSelect } } satisfies Prisma.StoreChatMessageInclude;

type MessageProduct = Prisma.ProductGetPayload<{ select: typeof messageProductSelect }>;

export type PublicChatProduct = {
  id: string;
  name: string;
  name_bn: string | null;
  slug: string;
  price: number;
  compare_at_price: number | null;
  thumbnail: ReturnType<typeof toPublicMedia>;
};

export type PublicChatMessage = {
  id: string;
  side: ChatSide;
  /** Can be empty when the message is only a product card. */
  body: string;
  /** Product the message shows as a card, or null. */
  product: PublicChatProduct | null;
  /** Written by website support (not by the store). Screens show it with a "Website support" badge. */
  staff: boolean;
  created_at: string;
};

export function toPublicChatProduct(product: MessageProduct): PublicChatProduct {
  return {
    id: product.id.toString(),
    name: product.name,
    name_bn: product.name_bn,
    slug: product.slug,
    price: Number(product.price),
    compare_at_price: product.compare_at_price === null ? null : Number(product.compare_at_price),
    thumbnail: toPublicMedia(product.thumbnail),
  };
}

export function toPublicChatMessage(
  m: Pick<StoreChatMessage, "id" | "side" | "body" | "created_at" | "staff"> & { product?: MessageProduct | null },
): PublicChatMessage {
  return {
    id: m.id.toString(),
    side: m.side === "store" ? "store" : "customer",
    body: m.body,
    product: m.product ? toPublicChatProduct(m.product) : null,
    staff: m.staff,
    created_at: m.created_at.toISOString(),
  };
}

const chatInclude = {
  vendor: {
    select: {
      id: true,
      shop_name: true,
      shop_name_bn: true,
      slug: true,
      status: true,
      logo: true,
    },
  },
  customer: {
    select: { id: true, first_name: true, last_name: true, avatar: true, avatar_preset: true },
  },
  product: {
    select: { id: true, name: true, name_bn: true, slug: true, thumbnail: true },
  },
} satisfies Prisma.StoreChatInclude;

export { chatInclude };

export type ChatWithRelations = Prisma.StoreChatGetPayload<{ include: typeof chatInclude }>;

/** Chat summary as seen by one side. Presence is only attached for the customer view. */
export function toPublicChat(
  chat: ChatWithRelations,
  side: ChatSide,
  extra?: { online?: boolean; last_seen_at?: string | null },
  /** Store side only: `true` when the viewer is platform staff watching a chat that is not theirs. */
  oversight = false,
) {
  const presence = extra ? { online: extra.online ?? false, last_seen_at: extra.last_seen_at ?? null } : {};
  return {
    id: chat.id.toString(),
    /** `support` = no product was picked, so moderators answer; `store` = the product's store answers. */
    kind: chat.vendor ? ("store" as const) : ("support" as const),
    store: chat.vendor
      ? {
          id: chat.vendor.id.toString(),
          name: chat.vendor.shop_name,
          name_bn: chat.vendor.shop_name_bn,
          slug: chat.vendor.slug,
          logo: toPublicMedia(chat.vendor.logo),
          ...presence,
        }
      : {
          id: PLATFORM_CHAT_ID,
          name: "Support team",
          name_bn: "সাপোর্ট টিম",
          slug: "",
          logo: null,
          ...presence,
        },
    product: chat.product
      ? {
          id: chat.product.id.toString(),
          name: chat.product.name,
          name_bn: chat.product.name_bn,
          slug: chat.product.slug,
          thumbnail: toPublicMedia(chat.product.thumbnail),
        }
      : null,
    customer: {
      id: chat.customer.id.toString(),
      name: `${chat.customer.first_name} ${chat.customer.last_name}`.trim(),
      avatar: toPublicMedia(chat.customer.avatar),
      /** Built-in avatar id, used when the shopper has not uploaded a photo. */
      avatar_preset: chat.customer.avatar_preset ?? null,
    },
    preview: chat.last_message_preview,
    /**
     * The shopper deleted the conversation. The store side keeps the history but it is closed:
     * no replies until the shopper writes again (which reopens it).
     */
    closed: hiddenFromCustomer(chat),
    closed_at: chat.customer_deleted_at ? chat.customer_deleted_at.toISOString() : null,
    /** Platform staff overseeing someone else's chat. Their view never clears or shows the team's unread. */
    oversight,
    unread: side === "customer" ? chat.customer_unread : oversight ? 0 : chat.store_unread,
    last_message_at: chat.last_message_at.toISOString(),
    created_at: chat.created_at.toISOString(),
  };
}

/**
 * A shopper who deleted a chat no longer sees it until something new arrives; they never see
 * anything sent before the deletion. The store and staff keep the full history.
 */
export function hiddenFromCustomer(chat: { customer_deleted_at: Date | null; last_message_at: Date }) {
  return Boolean(chat.customer_deleted_at && chat.last_message_at <= chat.customer_deleted_at);
}

/** Roles that can read and answer every chat from the dashboard (store-side). */
export const CHAT_OVERSIGHT_ROLES = ["super_admin", "admin"] as const;
export function isChatOversight(role: string) {
  return (CHAT_OVERSIGHT_ROLES as readonly string[]).includes(role);
}

/**
 * Which side of a chat the user is on for this request.
 * `as=store` needs a membership (owner / helper) of the chat's store — or, for platform chats
 * (no store), an active moderator account. Super admins and admins may open any chat
 * (`member: false` → they see it, but it never marks the team's unread messages as read).
 * `as=customer` is the chat's customer.
 */
export async function resolveChatAccess(
  chatId: bigint,
  userId: bigint,
  as: ChatSide,
  role = "",
): Promise<{ chat: ChatWithRelations; side: ChatSide; member: boolean } | null> {
  const chat = await prisma.storeChat.findUnique({ where: { id: chatId }, include: chatInclude });
  if (!chat) return null;
  if (as === "customer") {
    return chat.customer_id === userId && !hiddenFromCustomer(chat) ? { chat, side: "customer", member: true } : null;
  }
  const members = await storeMemberIds(chat.vendor_id);
  // A chat the shopper deleted is only visible to admins / super admins (until the clean-up removes it).
  if (chat.closed && !isChatOversight(role)) return null;
  if (members.includes(userId.toString())) return { chat, side: "store", member: true };
  if (isChatOversight(role)) return { chat, side: "store", member: false };
  return null;
}

/**
 * What a signed-in user answers in the dashboard inbox:
 * their store's chats, or — for moderators without a store — the platform chats.
 */
export type ChatScope =
  | { kind: "all"; ownVendorId: bigint | null }
  | { kind: "store"; vendorId: bigint }
  | { kind: "support" };

export async function chatScopeFor(userId: bigint, role: string): Promise<ChatScope | null> {
  if (isChatOversight(role)) return { kind: "all", ownVendorId: await userStoreId(userId) };
  const vendorId = await userStoreId(userId);
  if (vendorId) return { kind: "store", vendorId };
  return role === "moderator" ? { kind: "support" } : null;
}

/** Store the user works for, or null (customers, staff without a store). */
export async function userStoreId(userId: bigint): Promise<bigint | null> {
  const member = await prisma.vendorMember.findFirst({ where: { user_id: userId }, select: { vendor_id: true } });
  if (member) return member.vendor_id;
  const owned = await prisma.vendor.findFirst({
    where: { user_id: userId, deleted_at: null },
    select: { id: true },
  });
  return owned?.id ?? null;
}

/**
 * Save a message, bump the unread counter of the other side and push it over WebSocket.
 * The store team is also notified (inbox bell) when they had nothing unread yet.
 */
export async function postChatMessage(params: {
  chat: StoreChat;
  side: ChatSide;
  senderId: bigint;
  body: string;
  senderName: string;
  storeName: string;
  /** Shows this product as a card in the message; the chat's current product follows it. */
  productId?: bigint;
  /** Written by website support (an admin / moderator answering as the platform, not the store). */
  staff?: boolean;
}): Promise<PublicChatMessage> {
  const { chat, side, senderId, body, productId } = params;
  const staff = params.staff ?? false;
  const wasStoreUnread = chat.store_unread;

  const [message] = await prisma.$transaction([
    prisma.storeChatMessage.create({
      data: { chat_id: chat.id, sender_id: senderId, side, body, product_id: productId ?? null, staff },
      include: messageInclude,
    }),
    prisma.storeChat.update({
      where: { id: chat.id },
      data: {
        last_message_at: new Date(),
        // A new message reopens a chat the shopper had deleted.
        closed: false,
        last_message_preview: previewText(body.trim() || "📦", 160),
        ...(productId ? { product_id: productId } : {}),
        ...(side === "customer" ? { store_unread: { increment: 1 } } : { customer_unread: { increment: 1 } }),
      },
    }),
  ]);

  const publicMessage = toPublicChatMessage(message);
  const members = await storeMemberIds(chat.vendor_id);
  const recipients = await chatRecipientIds(chat.vendor_id);
  const event = { type: "message" as const, chat_id: chat.id.toString(), message: publicMessage };
  emitToChatCustomer(chat, event);
  emitToUsers(recipients, event, "store");

  if (side === "customer" && wasStoreUnread === 0) {
    const presence = await storePresence(chat.vendor_id);
    // Online teams already see it live; offline ones get the bell + link.
    if (!presence.online) {
      await notifyUsers(
        members.map((id) => BigInt(id)),
        {
          type: "store_chat",
          title: `New message from ${params.senderName}`,
          body: previewText(body, 160),
          link: `/chats?c=${chat.id.toString()}`,
        },
      ).catch(() => undefined);
    }
  }

  return publicMessage;
}

export async function markChatRead(chat: StoreChat, side: ChatSide) {
  const unread = side === "customer" ? chat.customer_unread : chat.store_unread;
  if (unread === 0) return;
  await prisma.storeChat.update({
    where: { id: chat.id },
    data: side === "customer" ? { customer_unread: 0 } : { store_unread: 0 },
  });
  const event = { type: "read" as const, chat_id: chat.id.toString(), side };
  if (side === "customer") emitToUsers(await chatRecipientIds(chat.vendor_id), event, "store");
  else emitToChatCustomer(chat, event);
}

import { API_URL } from "@/lib/api";

export const CHAT_MESSAGE_MAX = 2000;

export type ChatSide = "customer" | "store";

export type StoreChat = {
  id: string;
  /** `support` = chat started without a product (moderators answer). */
  kind?: "store" | "support";
  product?: { id: string; name: string; slug: string; thumbnail: { path: string } | null } | null;
  store: { id: string; name: string; slug?: string };
  /** Super admin / admin looking at a chat that belongs to another store (or to support). */
  oversight?: boolean;
  /** The shopper deleted the conversation: history is kept, but it is closed until they write again. */
  closed?: boolean;
  closed_at?: string | null;
  /** Which side the signed-in user is on: store team (default) or the shopper side of a support chat. */
  viewAs?: ChatSide;
  customer: { id: string; name: string; avatar: { id: string; path: string } | null; avatar_preset?: string | null };
  preview: string | null;
  unread: number;
  last_message_at: string;
  created_at: string;
};

/** Product shown as a card inside a message. */
export type ChatMessageProduct = {
  id: string;
  name: string;
  slug: string;
  price: number;
  compare_at_price: number | null;
  thumbnail: { path: string } | null;
};

export type ChatMessage = {
  id: string;
  side: ChatSide;
  /** Empty when the message is only a product card. */
  body: string;
  product?: ChatMessageProduct | null;
  /** Written by website support (moderator / admin / super admin), not by the store. */
  staff?: boolean;
  created_at: string;
};

/** A shopper or store owner that website support can message directly. */
export type DirectTarget = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  avatar: { id: string; path: string } | null;
  avatar_preset: string | null;
  store_name: string | null;
};

export type ChatEvent =
  | { type: "ready" }
  | { type: "message"; chat_id: string; message: ChatMessage }
  | { type: "read"; chat_id: string; side: ChatSide }
  | { type: "typing"; chat_id: string; side: ChatSide }
  | { type: "closed"; chat_id: string }
  | { type: "presence"; vendor_id: string; online: boolean; last_seen_at: string | null };

/**
 * Where the browser opens the chat socket. Local dev / preview: this origin (`/ws` is proxied by
 * Vite to the API). On Vercel (no WebSocket proxying): straight to the API host (`VITE_WS_URL`).
 */
export function chatSocketUrl(path: string, ticket: string) {
  const base = (import.meta.env.VITE_WS_URL as string | undefined) || API_URL || window.location.origin;
  return `${base.replace(/\/$/, "").replace(/^http/i, "ws")}${path}?ticket=${encodeURIComponent(ticket)}`;
}

export function formatChatTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const sameDay = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(undefined, sameDay
    ? { hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Public storefront page of a product (`/shop/<slug>`). */
export const STOREFRONT_URL =
  (import.meta.env.VITE_STOREFRONT_URL as string | undefined)?.replace(/\/$/, "") ?? "http://localhost:3000";

export function productPageUrl(slug: string) {
  return `${STOREFRONT_URL}/shop/${encodeURIComponent(slug)}`;
}

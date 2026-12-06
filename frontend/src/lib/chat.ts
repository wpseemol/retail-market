import { PUBLIC_API_URL } from "@/lib/api";

export const CHAT_MESSAGE_MAX = 2000;

export type ChatSide = "customer" | "store";

export type ChatMedia = { id: string; path: string } | null;

export type ChatProductRef = {
  id: string;
  name: string;
  name_bn: string | null;
  slug: string;
  thumbnail: ChatMedia;
};

export type StoreChat = {
  id: string;
  /** `support` = no product was picked, moderators answer. `store` = the product's store answers. */
  kind: "store" | "support";
  /** Product the chat is about, if any. */
  product: ChatProductRef | null;
  store: {
    id: string;
    name: string;
    name_bn: string | null;
    slug: string;
    logo: ChatMedia;
    online?: boolean;
    last_seen_at?: string | null;
  };
  customer: { id: string; name: string; avatar: ChatMedia };
  preview: string | null;
  unread: number;
  last_message_at: string;
  created_at: string;
};

/** Product shown as a card inside a message (photo, price, link). */
export type ChatMessageProduct = ChatProductRef & { price: number; compare_at_price: number | null };

export type ChatMessage = {
  id: string;
  side: ChatSide;
  /** Empty when the message is only a product card. */
  body: string;
  product?: ChatMessageProduct | null;
  /** Written by website support (not by the store): shown with a "Website support" badge. */
  staff?: boolean;
  created_at: string;
};

export type ChatPresence = { online: boolean; last_seen_at: string | null };

export type ChatEvent =
  | { type: "ready" }
  | { type: "message"; chat_id: string; message: ChatMessage }
  | { type: "read"; chat_id: string; side: ChatSide }
  | { type: "typing"; chat_id: string; side: ChatSide }
  | { type: "presence"; vendor_id: string; online: boolean; last_seen_at: string | null };

/** `https://api.x.com` → `wss://api.x.com` (sockets go straight to the API; the Next.js proxy cannot upgrade). */
export function chatSocketUrl(path: string, ticket: string) {
  const base = PUBLIC_API_URL.replace(/^http/i, "ws");
  return `${base}${path}?ticket=${encodeURIComponent(ticket)}`;
}

export function formatChatTime(iso: string, locale: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const sameDay = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", sameDay
    ? { hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
}

export function formatLastSeen(iso: string | null | undefined, locale: string) {
  if (!iso) return null;
  return formatChatTime(iso, locale);
}

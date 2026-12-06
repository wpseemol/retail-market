import { API_URL } from "@/lib/api";

export const CHAT_MESSAGE_MAX = 2000;

export type ChatSide = "customer" | "store";

export type StoreChat = {
  id: string;
  /** `support` = chat started without a product (moderators answer). */
  kind?: "store" | "support";
  product?: { id: string; name: string; slug: string; thumbnail: { path: string } | null } | null;
  store: { id: string; name: string };
  customer: { id: string; name: string; avatar: { id: string; path: string } | null };
  preview: string | null;
  unread: number;
  last_message_at: string;
  created_at: string;
};

export type ChatMessage = {
  id: string;
  side: ChatSide;
  body: string;
  created_at: string;
};

export type ChatEvent =
  | { type: "ready" }
  | { type: "message"; chat_id: string; message: ChatMessage }
  | { type: "read"; chat_id: string; side: ChatSide }
  | { type: "typing"; chat_id: string; side: ChatSide }
  | { type: "presence"; vendor_id: string; online: boolean; last_seen_at: string | null };

export function chatSocketUrl(path: string, ticket: string) {
  return `${API_URL.replace(/^http/i, "ws")}${path}?ticket=${encodeURIComponent(ticket)}`;
}

export function formatChatTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const sameDay = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(undefined, sameDay
    ? { hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

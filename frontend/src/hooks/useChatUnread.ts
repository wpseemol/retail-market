"use client";

import { useEffect, useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api";
import type { ChatEvent, StoreChat } from "@/lib/chat";
import { useChatSocket } from "@/hooks/useChatSocket";

const POLL_MS = 60_000;

/** One conversation with replies the shopper has not read yet. */
export type UnreadChat = {
  id: string;
  /** Who wrote: the store name, or null for the support team. */
  storeName: string | null;
  storeNameBn: string | null;
  preview: string | null;
  unread: number;
};

export type ChatUnreadState = {
  /** Total unread messages across all chats (the number on the badge). */
  count: number;
  chats: UnreadChat[];
};

const EMPTY: ChatUnreadState = { count: 0, chats: [] };

let state: ChatUnreadState = EMPTY;
const listeners = new Set<() => void>();

function publish(next: ChatUnreadState) {
  const same =
    next.count === state.count &&
    next.chats.length === state.chats.length &&
    next.chats.every((c, i) => c.id === state.chats[i]?.id && c.unread === state.chats[i]?.unread && c.preview === state.chats[i]?.preview);
  if (same) return;
  state = next;
  listeners.forEach((l) => l());
}

let inflight: Promise<void> | null = null;
let again = false;

/** Re-read the unread chats now (after a message arrives, or after the shopper reads / deletes one). */
export function refreshChatUnread(): Promise<void> {
  if (inflight) {
    // A request is already running and may have started before the change that asked for this one.
    again = true;
    return inflight;
  }
  inflight = apiFetch<{ chats: StoreChat[] }>("/api/chat/conversations?as=customer&limit=30")
    .then((data) => {
      const chats = data.chats
        .filter((c) => c.unread > 0)
        .map<UnreadChat>((c) => ({
          id: c.id,
          storeName: c.kind === "support" ? null : c.store.name,
          storeNameBn: c.kind === "support" ? null : c.store.name_bn,
          preview: c.preview,
          unread: c.unread,
        }));
      publish({ count: chats.reduce((n, c) => n + c.unread, 0), chats });
    })
    .catch(() => undefined /* keep the last value */)
    .finally(() => {
      inflight = null;
      if (again) {
        again = false;
        void refreshChatUnread();
      }
    });
  return inflight;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Read-only view of the shared unread state (header badge, account menu, sidebar). */
export function useChatUnread(enabled: boolean): ChatUnreadState {
  const current = useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
  return enabled ? current : EMPTY;
}

/**
 * Keeps the shared state fresh. Mount it once (the header does): one fetch on load, a push over the
 * chat WebSocket when a store replies, a light poll as a fallback, and a refresh when the tab
 * regains focus. Clears the badge when the shopper logs out.
 */
export function useChatUnreadSync(enabled: boolean) {
  useChatSocket({
    enabled,
    onEvent: (event: ChatEvent) => {
      if (event.type === "message" && event.message.side === "store") void refreshChatUnread();
    },
  });

  useEffect(() => {
    if (!enabled) {
      publish(EMPTY);
      return;
    }
    void refreshChatUnread();
    const timer = window.setInterval(() => {
      if (!document.hidden) void refreshChatUnread();
    }, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) void refreshChatUnread();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled]);
}

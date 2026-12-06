"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

const POLL_MS = 60_000;

/** Number of store chats with unread replies (shopper side). Polled lightly; 0 when logged out. */
export function useChatUnread(enabled: boolean) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    async function load() {
      try {
        const data = await apiFetch<{ unread_count: number }>("/api/chat/unread-count?as=customer");
        if (!cancelled) setCount(data.unread_count);
      } catch {
        /* keep last value */
      }
    }
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled]);

  return enabled ? count : 0;
}

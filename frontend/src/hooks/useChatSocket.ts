"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { chatSocketUrl, type ChatEvent } from "@/lib/chat";

export type ChatSocketStatus = "connecting" | "live" | "polling";

type Options = {
  enabled?: boolean;
  /** Stores whose online state this tab wants pushed (storefront only). */
  watchVendorIds?: string[];
  onEvent: (event: ChatEvent) => void;
};

type Api = { send: (frame: Record<string, unknown>) => void; status: ChatSocketStatus };

/**
 * One authenticated WebSocket to `/ws/chat`. The ticket comes from the BFF
 * (`POST /api/chat/ws-ticket`) because the session cookie is httpOnly.
 * After repeated failures it reports `polling` so screens can fall back to HTTP,
 * but it keeps retrying in the background.
 */
export function useChatSocket({ enabled = true, watchVendorIds, onEvent }: Options): Api {
  const [status, setStatus] = useState<ChatSocketStatus>("connecting");
  const socketRef = useRef<WebSocket | null>(null);
  const handlerRef = useRef(onEvent);
  const watchRef = useRef<string[]>([]);
  const watchKey = (watchVendorIds ?? []).join(",");

  useEffect(() => {
    handlerRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    watchRef.current = watchKey ? watchKey.split(",") : [];
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      for (const vendor_id of watchRef.current) socket.send(JSON.stringify({ type: "watch", vendor_id }));
    }
  }, [watchKey]);

  useEffect(() => {
    if (!enabled || typeof WebSocket === "undefined") return;
    let stopped = false;
    let attempts = 0;
    let retryTimer: number | undefined;

    async function connect() {
      if (stopped) return;
      try {
        const { ticket, path } = await apiFetch<{ ticket: string; path: string }>("/api/chat/ws-ticket", {
          method: "POST",
          body: { as: "customer" },
        });
        if (stopped) return;
        const socket = new WebSocket(chatSocketUrl(path, ticket));
        socketRef.current = socket;
        socket.onopen = () => {
          attempts = 0;
          setStatus("live");
          for (const vendor_id of watchRef.current) socket.send(JSON.stringify({ type: "watch", vendor_id }));
        };
        socket.onmessage = (message) => {
          try {
            handlerRef.current(JSON.parse(String(message.data)) as ChatEvent);
          } catch {
            /* ignore malformed frame */
          }
        };
        socket.onclose = () => {
          if (socketRef.current === socket) socketRef.current = null;
          retry();
        };
        socket.onerror = () => socket.close();
      } catch {
        retry();
      }
    }

    function retry() {
      if (stopped) return;
      attempts += 1;
      if (attempts >= 3) setStatus("polling");
      else setStatus("connecting");
      const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempts, 5));
      retryTimer = window.setTimeout(() => void connect(), delay);
    }

    void connect();
    return () => {
      stopped = true;
      window.clearTimeout(retryTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [enabled]);

  function send(frame: Record<string, unknown>) {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(frame));
  }

  return { send, status };
}

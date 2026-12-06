import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { chatSocketUrl, type ChatEvent } from "@/lib/storeChat";

export type StoreChatSocketStatus = "connecting" | "live" | "polling";

const HEARTBEAT_MS = 30_000;

/**
 * Store-side WebSocket to `/ws/chat`. While it is open the store shows as **online** to shoppers.
 * If sockets are blocked by the host, it falls back to `POST /api/chat/heartbeat` so the store
 * still shows online while the dashboard is open, and reports `polling` so screens can poll.
 */
export function useStoreChatSocket(
  onEvent: (event: ChatEvent) => void,
  enabled = true,
) {
  const [status, setStatus] = useState<StoreChatSocketStatus>("connecting");
  const socketRef = useRef<WebSocket | null>(null);
  const handlerRef = useRef(onEvent);

  useEffect(() => {
    handlerRef.current = onEvent;
  }, [onEvent]);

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
          body: { as: "store" },
        });
        if (stopped) return;
        const socket = new WebSocket(chatSocketUrl(path, ticket));
        socketRef.current = socket;
        socket.onopen = () => {
          attempts = 0;
          setStatus("live");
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
      setStatus(attempts >= 3 ? "polling" : "connecting");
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

  // Fallback presence: ping while the socket is not live.
  useEffect(() => {
    if (!enabled || status === "live") return;
    const beat = () => {
      if (document.hidden) return;
      apiFetch("/api/chat/heartbeat", { method: "POST", body: {} }).catch(() => undefined);
    };
    beat();
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    return () => window.clearInterval(timer);
  }, [enabled, status]);

  function send(frame: Record<string, unknown>) {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(frame));
  }

  return { status, send };
}

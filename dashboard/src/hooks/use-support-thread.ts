import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiFetch } from "@/lib/api";
import type {
  SupportDetailResponse,
  SupportMessage,
  SupportPermissions,
  SupportTicket,
} from "@/lib/support";

const LIVE_POLL_MS = 4000;
const TICKET_POLL_MS = 20000;

/**
 * Loads one support conversation and keeps it fresh by polling `?after=<lastMessageId>`
 * (the API has no websockets). Live chats poll fast, tickets slowly; hidden tabs pause.
 */
export function useSupportThread(basePath: string, id: string | undefined) {
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [permissions, setPermissions] = useState<SupportPermissions | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; status: number } | null>(null);
  const lastId = useRef(0);

  const apply = useCallback((data: SupportDetailResponse, replace: boolean) => {
    setTicket(data.ticket);
    if (data.permissions) setPermissions(data.permissions);
    setMessages((prev) => {
      const base = replace ? [] : prev;
      const known = new Set(base.map((m) => m.id));
      const fresh = data.messages.filter((m) => !known.has(m.id));
      const next = fresh.length ? [...base, ...fresh] : base;
      const last = next[next.length - 1];
      lastId.current = last ? Number(last.id) : 0;
      return next;
    });
  }, []);

  const load = useCallback(
    async (mode: "full" | "poll") => {
      if (!id) return;
      try {
        const after = mode === "poll" ? lastId.current : 0;
        const data = await apiFetch<SupportDetailResponse>(`${basePath}/${id}?after=${after}`, {
          method: "GET",
        });
        apply(data, mode === "full");
        setError(null);
      } catch (err) {
        if (mode === "poll") return;
        setError({
          message: err instanceof ApiError ? err.message : "Could not load this conversation",
          status: err instanceof ApiError ? err.status : 0,
        });
      } finally {
        if (mode === "full") setLoading(false);
      }
    },
    [apply, basePath, id],
  );

  useEffect(() => {
    lastId.current = 0;
    setTicket(null);
    setMessages([]);
    setLoading(true);
    void load("full");
  }, [load]);

  const closed = ticket?.status === "closed";
  const interval = ticket?.channel === "live_chat" ? LIVE_POLL_MS : TICKET_POLL_MS;

  useEffect(() => {
    if (!id || closed || !ticket) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void load("poll");
    }, interval);
    return () => window.clearInterval(timer);
  }, [closed, id, interval, load, ticket]);

  /** Append a message the user just sent without waiting for the next poll. */
  const append = useCallback((message: SupportMessage) => {
    setMessages((prev) => {
      if (prev.some((m) => m.id === message.id)) return prev;
      lastId.current = Math.max(lastId.current, Number(message.id));
      return [...prev, message];
    });
  }, []);

  return { ticket, messages, permissions, loading, error, reload: () => load("full"), poll: () => load("poll"), append, setTicket, setPermissions };
}

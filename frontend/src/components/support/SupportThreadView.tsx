"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2, SendHorizontal } from "lucide-react";
import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { ApiError, apiFetch } from "@/lib/api";
import { format } from "@/i18n/config";
import {
  formatSupportTime,
  SUPPORT_MESSAGE_MAX,
  type SupportDetailResponse,
  type SupportMessage,
  type SupportTicket,
} from "@/lib/support";
import { createSupportReplySchema, type SupportReplyValues } from "@/lib/validators/support";
import { PRIMARY_BUTTON, SECONDARY_BUTTON, STATUS_STYLES, TEXTAREA_CLASS } from "./supportStyles";

const LIVE_POLL_MS = 4000;
const TICKET_POLL_MS = 20000;

/** One support conversation. Polls `?after=<lastId>` — the API has no websockets. */
export default function SupportThreadView({ ticketId }: { ticketId: string }) {
  const { t, locale } = useI18n();
  const copy = t.support.thread;
  const router = useRouter();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);
  const lastId = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const shownCount = useRef(0);

  const schema = useMemo(() => createSupportReplySchema(t.support.validation), [t]);
  const form = useForm<SupportReplyValues>({ resolver: zodResolver(schema), defaultValues: { body: "" } });
  const length = useWatch({ control: form.control, name: "body" })?.length ?? 0;

  const merge = useCallback((incoming: SupportMessage[], replace = false) => {
    setMessages((prev) => {
      const base = replace ? [] : prev;
      const known = new Set(base.map((m) => m.id));
      const fresh = incoming.filter((m) => !known.has(m.id));
      const next = fresh.length ? [...base, ...fresh] : base;
      const last = next[next.length - 1];
      lastId.current = last ? Number(last.id) : 0;
      return next;
    });
  }, []);

  const load = useCallback(
    async (mode: "full" | "poll") => {
      try {
        const after = mode === "poll" ? lastId.current : 0;
        const data = await apiFetch<SupportDetailResponse>(`/api/support/tickets/${ticketId}?after=${after}`);
        setTicket(data.ticket);
        merge(data.messages, mode === "full");
        setError(null);
      } catch (err) {
        if (mode === "full") {
          setError(err instanceof ApiError && err.status === 404 ? copy.notFound : err instanceof ApiError ? err.message : copy.loadFailed);
        }
      } finally {
        if (mode === "full") setLoading(false);
      }
    },
    [copy.loadFailed, copy.notFound, merge, ticketId],
  );

  useEffect(() => {
    lastId.current = 0;
    shownCount.current = 0;
    setLoading(true);
    void load("full");
  }, [load]);

  const closed = ticket?.status === "closed";
  const interval = ticket?.channel === "live_chat" ? LIVE_POLL_MS : TICKET_POLL_MS;
  useEffect(() => {
    if (!ticket || closed) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void load("poll");
    }, interval);
    return () => window.clearInterval(timer);
  }, [closed, interval, load, ticket]);

  useEffect(() => {
    if (messages.length !== shownCount.current) {
      bottomRef.current?.scrollIntoView({ behavior: shownCount.current === 0 ? "auto" : "smooth", block: "end" });
      shownCount.current = messages.length;
    }
  }, [messages.length]);

  async function onSend(values: SupportReplyValues) {
    setNotice(null);
    try {
      const data = await apiFetch<{ message: SupportMessage }>(`/api/support/tickets/${ticketId}/messages`, {
        method: "POST",
        body: { body: values.body },
      });
      merge([data.message]);
      form.reset({ body: "" });
      if (ticket?.status === "resolved" || ticket?.status === "waiting_requester") void load("poll");
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : copy.sendFailed);
      if (err instanceof ApiError && err.status === 409) void load("full");
    }
  }

  async function onClose() {
    setClosing(true);
    try {
      const data = await apiFetch<{ ticket: SupportTicket }>(`/api/support/tickets/${ticketId}/close`, { method: "POST" });
      setTicket(data.ticket);
      setConfirmClose(false);
      setNotice(copy.closeDone);
      void load("poll");
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : copy.closeFailed);
      setConfirmClose(false);
    } finally {
      setClosing(false);
    }
  }

  if (loading) {
    return (
      <main className="min-w-0 flex-1" aria-busy="true">
        <div className="h-96 animate-pulse rounded-2xl bg-bg-subtle" />
      </main>
    );
  }

  if (error || !ticket) {
    return (
      <main className="min-w-0 flex-1">
        <div className="rounded-2xl border border-border-default bg-bg-surface p-6 shadow-sm">
          <p className="m-0 text-sm text-error" role="alert">
            {error ?? copy.notFound}
          </p>
          <button type="button" onClick={() => router.push("/account/support")} className={`${SECONDARY_BUTTON} mt-4`}>
            {copy.backToList}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-w-0 flex-1">
      <section className="flex flex-col gap-4 rounded-2xl border border-border-default bg-bg-surface p-5 shadow-sm sm:p-6">
        <Link
          href="/account/support"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-text-secondary transition-colors hover:text-brand-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> {copy.back}
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-default pb-4">
          <div className="min-w-0">
            <h1 className="m-0 text-lg font-semibold text-text-primary sm:text-xl">{ticket.subject}</h1>
            <p className="m-0 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
              <span className="font-mono">{ticket.ticket_number}</span>
              <span>{t.support.channelName[ticket.channel]}</span>
              {ticket.agent_name ? <span>{format(t.support.list.agent, { name: ticket.agent_name })}</span> : null}
              {ticket.order ? <span>{format(t.support.list.order, { number: ticket.order.order_number })}</span> : null}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLES[ticket.status] ?? ""}`}>
              {t.support.status[ticket.status]}
            </span>
            {!closed ? (
              <button type="button" onClick={() => setConfirmClose(true)} className={SECONDARY_BUTTON}>
                {copy.closeAction}
              </button>
            ) : null}
          </div>
        </div>

        {ticket.channel === "live_chat" && !closed ? (
          <p className="m-0 text-xs text-text-secondary">{copy.liveHint}</p>
        ) : null}

        <div className="max-h-[55vh] min-h-48 overflow-y-auto rounded-xl bg-bg-subtle/40 p-3 sm:p-4">
          <ol className="m-0 flex list-none flex-col gap-3 p-0" aria-live="polite">
            {messages.map((m) =>
              m.from === "system" ? (
                <li key={m.id} className="flex flex-col items-center gap-0.5 py-1 text-center">
                  <span className="rounded-full bg-bg-subtle px-3 py-1 text-xs text-text-secondary">{m.body}</span>
                  <span className="text-[11px] text-text-secondary/80">{formatSupportTime(m.created_at, locale)}</span>
                </li>
              ) : (
                <li key={m.id} className={`flex flex-col gap-1 ${m.from === "requester" ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                      m.from === "requester"
                        ? "rounded-br-sm bg-brand-primary text-white"
                        : "rounded-bl-sm border border-border-default bg-bg-surface text-text-primary"
                    }`}
                  >
                    {m.body}
                  </div>
                  <span className="px-1 text-[11px] text-text-secondary">
                    {m.from === "requester" ? copy.you : m.author_name || copy.support} · {formatSupportTime(m.created_at, locale)}
                  </span>
                </li>
              ),
            )}
            <div ref={bottomRef} />
          </ol>
        </div>

        {notice ? (
          <p className="m-0 text-sm text-error" role="alert">
            {notice}
          </p>
        ) : null}

        {closed ? (
          <p className="m-0 rounded-xl border border-dashed border-border-default bg-bg-subtle/40 px-4 py-3 text-center text-sm text-text-secondary">
            {copy.closed}
          </p>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSend)} noValidate className="flex flex-col gap-2">
              <FormField
                control={form.control}
                name="body"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <textarea
                        {...field}
                        rows={3}
                        maxLength={SUPPORT_MESSAGE_MAX}
                        placeholder={copy.placeholder}
                        aria-label={copy.messageLabel}
                        className={TEXTAREA_CLASS}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                            event.preventDefault();
                            void form.handleSubmit(onSend)();
                          }
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs tabular-nums text-text-secondary">
                  {length}/{SUPPORT_MESSAGE_MAX} <span className="ml-2 hidden sm:inline">{copy.hint}</span>
                </span>
                <button type="submit" disabled={form.formState.isSubmitting} className={PRIMARY_BUTTON}>
                  {form.formState.isSubmitting ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <SendHorizontal className="size-4" aria-hidden="true" />
                  )}
                  {form.formState.isSubmitting ? copy.sending : copy.send}
                </button>
              </div>
            </form>
          </Form>
        )}
      </section>

      <Dialog open={confirmClose} onOpenChange={(open) => !closing && setConfirmClose(open)}>
        <DialogContent closeLabel={t.support.form.close} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{format(copy.closeTitle, { number: ticket.ticket_number })}</DialogTitle>
            <DialogDescription>{copy.closeDescription}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" disabled={closing} onClick={() => setConfirmClose(false)} className={SECONDARY_BUTTON}>
              {copy.closeCancel}
            </button>
            <button type="button" disabled={closing} onClick={() => void onClose()} className={PRIMARY_BUTTON}>
              {closing ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {copy.closeConfirm}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

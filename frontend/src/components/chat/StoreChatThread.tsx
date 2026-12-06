"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Headset, Loader2, Package, Paperclip, SendHorizontal, Store, Trash2 } from "lucide-react";
import ChatProductCard from "@/components/chat/ChatProductCard";
import DeleteChatDialog from "@/components/chat/DeleteChatDialog";
import { ProductChip, ProductPicker, type ChatProductChoice } from "@/components/chat/StartChatDialog";
import StorePresenceBadge from "@/components/chat/StorePresenceBadge";
import { useI18n } from "@/components/providers/LocaleProvider";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { useChatSocket } from "@/hooks/useChatSocket";
import { refreshChatUnread } from "@/hooks/useChatUnread";
import { ApiError, apiFetch } from "@/lib/api";
import { CHAT_MESSAGE_MAX, formatChatTime, type ChatEvent, type ChatMessage, type StoreChat } from "@/lib/chat";
import { format } from "@/i18n/config";
import { createChatMessageSchema, type ChatMessageValues } from "@/lib/validators/storeChat";

const POLL_MS = 5000;
const TYPING_SHOW_MS = 4000;
const TYPING_SEND_MS = 2500;

type ThreadResponse = { chat: StoreChat; messages: ChatMessage[] };

/** Customer side of one store chat: WebSocket for live messages, HTTP polling if sockets are blocked. */
export default function StoreChatThread({ chatId }: { chatId: string }) {
  const { t, locale } = useI18n();
  const copy = t.storeChat.thread;
  const router = useRouter();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [attached, setAttached] = useState<ChatProductChoice | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [chat, setChat] = useState<StoreChat | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const lastId = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const shownCount = useRef(0);
  const typingTimer = useRef<number | undefined>(undefined);
  const typingThrottled = useRef(false);

  const schema = useMemo(() => createChatMessageSchema(t.storeChat.validation), [t.storeChat.validation]);
  const form = useForm<ChatMessageValues>({ resolver: zodResolver(schema), defaultValues: { body: "" } });

  const length = useWatch({ control: form.control, name: "body" })?.length ?? 0;

  const merge = useCallback((incoming: ChatMessage[], replace = false) => {
    setMessages((prev) => {
      const base = replace ? [] : prev;
      const known = new Set(base.map((m) => m.id));
      const fresh = incoming.filter((m) => !known.has(m.id));
      return fresh.length ? [...base, ...fresh] : base;
    });
  }, []);

  useEffect(() => {
    const last = messages[messages.length - 1];
    lastId.current = last ? Number(last.id) : 0;
  }, [messages]);

  const load = useCallback(
    async (mode: "full" | "poll") => {
      try {
        const after = mode === "poll" ? lastId.current : 0;
        const data = await apiFetch<ThreadResponse>(`/api/chat/conversations/${chatId}?as=customer&after=${after}`);
        setChat(data.chat);
        merge(data.messages, mode === "full");
        setError(null);
        // Opening / refreshing the thread marks it read on the server, so the header badge drops.
        if (mode === "full" || data.messages.length > 0) void refreshChatUnread();
      } catch (err) {
        if (mode === "full") {
          setError(err instanceof ApiError && err.status === 404 ? copy.notFound : err instanceof ApiError ? err.message : copy.loadFailed);
        }
      } finally {
        if (mode === "full") setLoading(false);
      }
    },
    [chatId, copy.loadFailed, copy.notFound, merge],
  );

  useEffect(() => {
    void load("full");
  }, [load]);

  const storeId = chat?.store.id;
  const watch = useMemo(() => (storeId ? [storeId] : []), [storeId]);
  const onEvent = useCallback(
    (event: ChatEvent) => {
      if (event.type === "message" && event.chat_id === chatId) {
        merge([event.message]);
        if (event.message.side === "store") {
          setTyping(false);
          // Opening the thread marks it read; do the same for messages that arrive while it is open.
          void load("poll");
        }
      } else if (event.type === "presence" && event.vendor_id === storeId) {
        setChat((prev) =>
          prev ? { ...prev, store: { ...prev.store, online: event.online, last_seen_at: event.last_seen_at } } : prev,
        );
      } else if (event.type === "typing" && event.chat_id === chatId && event.side === "store") {
        setTyping(true);
        window.clearTimeout(typingTimer.current);
        typingTimer.current = window.setTimeout(() => setTyping(false), TYPING_SHOW_MS);
      }
    },
    [chatId, load, merge, storeId],
  );
  const { send, status } = useChatSocket({ enabled: Boolean(chat), watchVendorIds: watch, onEvent });

  // Poll only when the socket is not live (blocked host / offline); presence also refreshes here.
  useEffect(() => {
    if (!chat || status === "live") return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void load("poll");
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [chat, load, status]);

  useEffect(() => () => window.clearTimeout(typingTimer.current), []);

  useEffect(() => {
    if (messages.length !== shownCount.current) {
      bottomRef.current?.scrollIntoView({ behavior: shownCount.current === 0 ? "auto" : "smooth", block: "end" });
      shownCount.current = messages.length;
    }
  }, [messages.length]);

  async function onSend(values: ChatMessageValues) {
    setNotice(null);
    try {
      const data = await apiFetch<{ message: ChatMessage }>(`/api/chat/conversations/${chatId}/messages?as=customer`, {
        method: "POST",
        body: { body: values.body, ...(attached ? { product_id: attached.id } : {}) },
      });
      merge([data.message]);
      form.reset({ body: "" });
      if (attached) {
        setAttached(null);
        setAttachOpen(false);
        // The chat's product follows the card, so refresh the header.
        void load("poll");
      }
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : copy.sendFailed);
    }
  }

  function notifyTyping() {
    if (typingThrottled.current) return;
    typingThrottled.current = true;
    window.setTimeout(() => {
      typingThrottled.current = false;
    }, TYPING_SEND_MS);
    send({ type: "typing", chat_id: chatId });
  }

  if (loading) {
    return (
      <main className="min-w-0 flex-1" aria-busy="true">
        <div className="h-96 animate-pulse rounded-2xl bg-bg-subtle" />
      </main>
    );
  }

  if (error || !chat) {
    return (
      <main className="min-w-0 flex-1">
        <div className="rounded-2xl border border-border-default bg-bg-surface p-6 shadow-sm">
          <p className="m-0 text-sm text-error" role="alert">
            {error ?? copy.notFound}
          </p>
          <Link href="/account/messages" className="mt-4 inline-flex text-sm font-medium text-brand-primary hover:underline">
            {copy.back}
          </Link>
        </div>
      </main>
    );
  }

  const isSupport = chat.kind === "support";
  const storeName = isSupport ? t.storeChat.supportName : (locale === "bn" && chat.store.name_bn) || chat.store.name;


  return (
    <main className="min-w-0 flex-1">
      <section className="flex flex-col gap-4 rounded-2xl border border-border-default bg-bg-surface p-5 shadow-sm sm:p-6">
        <Link
          href="/account/messages"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-text-secondary transition-colors hover:text-brand-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> {copy.back}
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-default pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-default bg-bg-subtle text-text-secondary">
              {isSupport ? (
                <Headset className="size-5" aria-hidden="true" />
              ) : chat.store.logo?.path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={chat.store.logo.path} alt="" className="size-full object-cover" />
              ) : (
                <Store className="size-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h1 className="m-0 truncate text-lg font-semibold text-text-primary">{storeName}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <StorePresenceBadge online={chat.store.online ?? false} lastSeenAt={chat.store.last_seen_at} showLastSeen />
                <span className="text-[11px] text-text-secondary">
                  {status === "live" ? copy.live : status === "polling" ? copy.polling : copy.reconnecting}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isSupport ? null : (
              <Link
                href={`/stores/${chat.store.slug}`}
                className="inline-flex h-9 items-center rounded-lg border border-border-default px-3.5 text-sm font-medium text-text-primary hover:border-brand-primary hover:text-brand-primary"
              >
                {copy.visitStore}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border-default px-3 text-sm font-medium text-text-secondary transition-colors hover:border-error hover:text-error"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {t.storeChat.remove.button}
            </button>
          </div>
          <DeleteChatDialog
            chatId={chatId}
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            onDeleted={() => router.push("/account/messages")}
          />
        </div>

        {chat.product ? (
          <Link
            href={`/shop/${chat.product.slug}`}
            className="flex items-center gap-3 rounded-lg border border-border-default bg-bg-base p-2.5 transition-colors hover:border-brand-primary/50"
          >
            <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border-default bg-bg-subtle text-text-secondary">
              {chat.product.thumbnail?.path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={chat.product.thumbnail.path} alt="" className="size-full object-cover" />
              ) : (
                <Package className="size-4" aria-hidden="true" />
              )}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-[11px] text-text-secondary">{copy.aboutProduct}</span>
              <span className="truncate text-sm font-medium text-text-primary">
                {(locale === "bn" && chat.product.name_bn) || chat.product.name}
              </span>
            </span>
          </Link>
        ) : null}

        {!chat.store.online ? <p className="m-0 text-xs text-text-secondary">{isSupport ? copy.offlineNoteSupport : copy.offlineNote}</p> : null}

        <div className="max-h-[55vh] min-h-48 overflow-y-auto rounded-xl bg-bg-subtle/40 p-3 sm:p-4">
          {messages.length === 0 ? (
            <p className="m-0 py-8 text-center text-sm text-text-secondary">{copy.empty}</p>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-3 p-0" aria-live="polite">
              {messages.map((m) => (
                <li key={m.id} className={`flex flex-col gap-1 ${m.side === "customer" ? "items-end" : "items-start"}`}>
                  {m.product ? <ChatProductCard product={m.product} /> : null}
                  {m.body ? (
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                        m.side === "customer"
                          ? "rounded-br-sm bg-brand-primary text-white"
                          : m.staff
                            ? "rounded-bl-sm border border-brand-primary/40 bg-brand-tint text-text-primary"
                            : "rounded-bl-sm border border-border-default bg-bg-surface text-text-primary"
                      }`}
                    >
                      {m.body}
                    </div>
                  ) : null}
                  <span className="flex items-center gap-1.5 px-1 text-[11px] text-text-secondary">
                    {m.side === "customer" ? (
                      copy.you
                    ) : m.staff ? (
                      <span
                        title={t.storeChat.supportBadgeHint}
                        className="inline-flex items-center gap-1 rounded-full bg-brand-primary px-2 py-0.5 text-[10px] font-semibold text-white"
                      >
                        <Headset className="size-3" aria-hidden />
                        {t.storeChat.supportBadge}
                      </span>
                    ) : (
                      storeName
                    )}{" "}
                    · {formatChatTime(m.created_at, locale)}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {typing ? (
            <p className="m-0 mt-2 text-xs italic text-text-secondary" aria-live="polite">
              {format(copy.typing, { name: storeName })}
            </p>
          ) : null}
          <div ref={bottomRef} />
        </div>

        {notice ? (
          <p className="m-0 text-sm text-error" role="alert">
            {notice}
          </p>
        ) : null}

        <Form {...form}>
          <form onSubmit={(event) => void form.handleSubmit(onSend)(event)} noValidate className="flex flex-col gap-2">
            <FormField
              control={form.control}
              name="body"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <textarea
                      {...field}
                      rows={3}
                      maxLength={CHAT_MESSAGE_MAX}
                      placeholder={copy.placeholder}
                      aria-label={copy.messageLabel}
                      className="w-full resize-none rounded-lg border border-border-default bg-bg-base px-3.5 py-2.5 text-sm text-text-primary outline-none transition-colors placeholder:text-text-secondary/70 focus:border-brand-primary aria-invalid:border-error"
                      onChange={(event) => {
                        field.onChange(event);
                        notifyTyping();
                      }}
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
            {attached ? (
              <ProductChip product={attached} onRemove={() => setAttached(null)} removeLabel={copy.attachRemove} />
            ) : attachOpen && !isSupport ? (
              <div className="flex flex-col gap-1.5 rounded-lg border border-border-default bg-bg-base p-3">
                <p className="m-0 text-xs text-text-secondary">{copy.attachHint}</p>
                <ProductPicker onPick={(product) => setAttached(product)} onlyShop={chat.store.name} />
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-3 text-xs tabular-nums text-text-secondary">
                <span>
                  {length}/{CHAT_MESSAGE_MAX} <span className="ml-2 hidden sm:inline">{copy.hint}</span>
                </span>
                {isSupport || attached ? null : (
                  <button
                    type="button"
                    onClick={() => setAttachOpen((open) => !open)}
                    aria-expanded={attachOpen}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-default px-2 py-1 font-medium not-italic text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary"
                  >
                    <Paperclip className="size-3.5" aria-hidden="true" />
                    {copy.attach}
                  </button>
                )}
              </span>
              <button
                type="submit"
                disabled={form.formState.isSubmitting}
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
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
      </section>
    </main>
  );
}

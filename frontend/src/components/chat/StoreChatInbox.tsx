"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Headset, Loader2, MessageCircle, Package, Plus, RefreshCw, Store, Trash2 } from "lucide-react";
import DeleteChatDialog from "@/components/chat/DeleteChatDialog";
import StartChatDialog from "@/components/chat/StartChatDialog";
import StorePresenceBadge from "@/components/chat/StorePresenceBadge";
import { useI18n } from "@/components/providers/LocaleProvider";
import { useChatSocket } from "@/hooks/useChatSocket";
import { refreshChatUnread } from "@/hooks/useChatUnread";
import { ApiError, apiFetch } from "@/lib/api";
import { formatChatTime, type ChatEvent, type StoreChat } from "@/lib/chat";

const POLL_MS = 30_000;

export default function StoreChatInbox() {
  const { t, locale } = useI18n();
  const copy = t.storeChat.inbox;
  const [chats, setChats] = useState<StoreChat[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(() => {
    return apiFetch<{ chats: StoreChat[] }>("/api/chat/conversations?as=customer")
      .then((data) => {
        setChats(data.chats);
        setError(null);
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiError ? err.message : copy.loadFailed);
      });
  }, [copy.loadFailed]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const onEvent = useCallback(
    (event: ChatEvent) => {
      if (event.type === "presence") {
        setChats((prev) =>
          prev
            ? prev.map((c) =>
                c.store.id === event.vendor_id
                  ? { ...c, store: { ...c.store, online: event.online, last_seen_at: event.last_seen_at } }
                  : c,
              )
            : prev,
        );
      } else if (event.type === "message") {
        // Re-fetch so ordering, preview and unread stay exact.
        void load();
      }
    },
    [load],
  );

  const watch = chats?.map((c) => c.store.id);
  const watchKey = (watch ?? []).join(",");
  useChatSocket({ watchVendorIds: watchKey ? watchKey.split(",") : [], onEvent });

  return (
    <main className="min-w-0 flex-1">
      <section className="rounded-2xl border border-border-default bg-bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="relative inline-block pb-2 text-xl font-semibold text-text-primary sm:text-2xl">
              {copy.title}
              <span className="absolute bottom-0 left-0 h-0.5 w-7 bg-brand-primary" />
            </h1>
            <p className="mt-3 text-sm text-text-secondary">{copy.subtitle}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-brand-primary disabled:opacity-60"
            >
              {refreshing ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
              {copy.refresh}
            </button>
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-primary px-3.5 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="size-4" aria-hidden="true" />
              {t.storeChat.newChat}
            </button>
          </div>
        </div>
        <StartChatDialog open={newOpen} onOpenChange={setNewOpen} loginNext="/account/messages" />
        <DeleteChatDialog
          chatId={deleteId}
          open={deleteId !== null}
          onOpenChange={(open) => !open && setDeleteId(null)}
          onDeleted={(id) => {
            setChats((prev) => (prev ? prev.filter((c) => c.id !== id) : prev));
            void refreshChatUnread();
          }}
        />

        {chats === null && !error ? (
          <div className="mt-6 flex flex-col gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-bg-subtle" />
            ))}
          </div>
        ) : error && !chats ? (
          <p className="mt-6 text-sm text-error" role="alert">
            {error}
          </p>
        ) : chats && chats.length > 0 ? (
          <ul className="mt-6 flex list-none flex-col gap-3 p-0">
            {chats.map((chat) => (
              <li key={chat.id} className="flex items-stretch gap-2">
                <Link
                  href={`/account/messages/${chat.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-border-default bg-bg-base p-3.5 transition-colors hover:border-brand-primary/50"
                >
                  <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-default bg-bg-subtle text-text-secondary">
                    {chat.kind === "support" ? (
                      <Headset className="size-5" aria-hidden="true" />
                    ) : chat.store.logo?.path ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={chat.store.logo.path} alt="" className="size-full object-cover" />
                    ) : (
                      <Store className="size-5" aria-hidden="true" />
                    )}
                    <span
                      className={`absolute bottom-0 right-0 size-3 rounded-full border-2 border-bg-base ${chat.store.online ? "bg-emerald-500" : "bg-text-secondary/40"}`}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center justify-between gap-2">
                      <span className={`truncate text-[15px] text-text-primary ${chat.unread > 0 ? "font-semibold" : "font-medium"}`}>
                        {chat.kind === "support" ? t.storeChat.supportName : (locale === "bn" && chat.store.name_bn) || chat.store.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-text-secondary">{formatChatTime(chat.last_message_at, locale)}</span>
                    </span>
                    {chat.product ? (
                      <span className="flex items-center gap-1 truncate text-[11px] text-text-secondary">
                        <Package className="size-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{(locale === "bn" && chat.product.name_bn) || chat.product.name}</span>
                      </span>
                    ) : null}
                    <span className="flex items-center justify-between gap-2">
                      <span className={`truncate text-sm ${chat.unread > 0 ? "text-text-primary" : "text-text-secondary"}`}>
                        {chat.preview ?? ""}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <StorePresenceBadge online={chat.store.online ?? false} />
                        {chat.unread > 0 ? (
                          <span
                            className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand-primary px-1.5 text-[11px] font-semibold text-white"
                            aria-label={copy.unread}
                          >
                            {chat.unread}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setDeleteId(chat.id)}
                  aria-label={t.storeChat.remove.button}
                  title={t.storeChat.remove.button}
                  className="flex w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-default text-text-secondary transition-colors hover:border-error hover:text-error"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-2 rounded-xl border border-dashed border-border-default bg-bg-subtle/40 px-4 py-10 text-center">
            <MessageCircle className="size-8 text-text-secondary" aria-hidden="true" />
            <p className="m-0 text-sm font-medium text-text-primary">{copy.empty}</p>
            <p className="m-0 text-sm text-text-secondary">{copy.emptyHint}</p>
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              className="mt-2 inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="size-4" aria-hidden="true" />
              {t.storeChat.newChat}
            </button>
          </div>
        )}
      </section>
    </main>
  );
}

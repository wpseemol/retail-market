"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, LogIn, MessageCircle } from "lucide-react";
import StorePresenceBadge from "@/components/chat/StorePresenceBadge";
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
import { useChatSocket } from "@/hooks/useChatSocket";
import { ApiError, apiFetch } from "@/lib/api";
import { CHAT_MESSAGE_MAX, type ChatEvent, type ChatPresence, type StoreChat } from "@/lib/chat";
import { format } from "@/i18n/config";
import { createChatMessageSchema, type ChatMessageValues } from "@/lib/validators/storeChat";
import { useAppSelector } from "@/store/hooks";
import { selectAuthUser } from "@/store/authSlice";

const PRESENCE_POLL_MS = 30_000;
const BUTTON =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60";
const GHOST =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border-default px-4 text-sm font-medium text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary disabled:opacity-60";

/**
 * "Chat with store" + live online badge for the store page.
 * Chatting needs a login: guests get a login link that returns them to this page.
 */
export default function StoreChatButton({
  storeId,
  storeSlug,
  storeName,
  className = "",
}: {
  storeId: string;
  storeSlug: string;
  storeName: string;
  className?: string;
}) {
  const { t } = useI18n();
  const copy = t.storeChat;
  const router = useRouter();
  const user = useAppSelector(selectAuthUser);
  const [presence, setPresence] = useState<ChatPresence | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPresence = useCallback(() => {
    apiFetch<ChatPresence>(`/api/chat/stores/${encodeURIComponent(storeSlug)}`)
      .then((data) => setPresence({ online: data.online, last_seen_at: data.last_seen_at }))
      .catch(() => {
        /* keep the last known state */
      });
  }, [storeSlug]);

  useEffect(() => {
    loadPresence();
    const timer = window.setInterval(() => {
      if (!document.hidden) loadPresence();
    }, PRESENCE_POLL_MS);
    return () => window.clearInterval(timer);
  }, [loadPresence]);

  // Logged-in shoppers also get instant online/offline pushes over the socket.
  const watch = useMemo(() => [storeId], [storeId]);
  useChatSocket({
    enabled: Boolean(user),
    watchVendorIds: watch,
    onEvent: (event: ChatEvent) => {
      if (event.type === "presence" && event.vendor_id === storeId) {
        setPresence({ online: event.online, last_seen_at: event.last_seen_at });
      }
    },
  });

  const schema = useMemo(() => createChatMessageSchema(copy.validation), [copy.validation]);
  const form = useForm<ChatMessageValues>({ resolver: zodResolver(schema), defaultValues: { body: "" } });

  async function onSubmit(values: ChatMessageValues) {
    setError(null);
    try {
      const data = await apiFetch<{ chat: StoreChat }>("/api/chat/conversations", {
        method: "POST",
        body: { store_slug: storeSlug, message: values.body },
      });
      setOpen(false);
      form.reset({ body: "" });
      router.push(`/account/messages/${data.chat.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/stores/${storeSlug}`)}`);
        return;
      }
      setError(err instanceof ApiError ? err.message : copy.dialog.failed);
    }
  }

  const loginHref = `/login?next=${encodeURIComponent(`/stores/${storeSlug}`)}`;

  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      <StorePresenceBadge online={presence ? presence.online : null} lastSeenAt={presence?.last_seen_at} showLastSeen />
      {user ? (
        <button type="button" onClick={() => setOpen(true)} className={BUTTON}>
          <MessageCircle className="size-4" aria-hidden="true" />
          {copy.button}
        </button>
      ) : (
        <Link href={loginHref} className={BUTTON} title={copy.loginRequired}>
          <LogIn className="size-4" aria-hidden="true" />
          {copy.buttonLogin}
        </Link>
      )}

      <Dialog open={open} onOpenChange={(next) => !form.formState.isSubmitting && setOpen(next)}>
        <DialogContent closeLabel={copy.dialog.close} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{format(copy.dialog.title, { store: storeName })}</DialogTitle>
            <DialogDescription>{copy.dialog.description}</DialogDescription>
          </DialogHeader>
          <p className="m-0 flex items-center gap-2 text-xs text-text-secondary">
            <StorePresenceBadge online={presence ? presence.online : null} lastSeenAt={presence?.last_seen_at} />
            {presence ? (presence.online ? copy.onlineHint : copy.offlineHint) : null}
          </p>
          <Form {...form}>
            <form onSubmit={(event) => void form.handleSubmit(onSubmit)(event)} noValidate className="flex flex-col gap-3">
              <FormField
                control={form.control}
                name="body"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <textarea
                        {...field}
                        rows={4}
                        maxLength={CHAT_MESSAGE_MAX}
                        placeholder={copy.dialog.placeholder}
                        aria-label={copy.dialog.messageLabel}
                        className="w-full resize-none rounded-lg border border-border-default bg-bg-base px-3.5 py-2.5 text-sm text-text-primary outline-none transition-colors placeholder:text-text-secondary/70 focus:border-brand-primary aria-invalid:border-error"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {error ? (
                <p className="m-0 text-sm text-error" role="alert">
                  {error}
                </p>
              ) : null}
              <DialogFooter>
                <button type="button" onClick={() => setOpen(false)} disabled={form.formState.isSubmitting} className={GHOST}>
                  {copy.dialog.cancel}
                </button>
                <button type="submit" disabled={form.formState.isSubmitting} className={BUTTON}>
                  {form.formState.isSubmitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                  {form.formState.isSubmitting ? copy.dialog.sending : copy.dialog.send}
                </button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Headset, Loader2, Package, Search, Store, X } from "lucide-react";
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
import { ApiError, apiFetch } from "@/lib/api";
import { CHAT_MESSAGE_MAX, type ChatPresence, type StoreChat } from "@/lib/chat";
import { format } from "@/i18n/config";
import { fetchSearchSuggestions, searchQueryIssue, type SearchSuggestProduct } from "@/lib/search";
import { createChatMessageSchema, type ChatMessageValues } from "@/lib/validators/storeChat";

const BUTTON =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60";
const GHOST =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border-default px-4 text-sm font-medium text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary disabled:opacity-60";

export type ChatProductChoice = {
  id: string;
  name: string;
  image?: string | null;
  /** Name of the store that sells it (display only; the server decides who answers). */
  shop?: string | null;
};

/**
 * Start a chat. The server picks who answers:
 * - a product is selected → the store that sells that product
 * - nothing selected → the support moderators
 * `lockedProduct` (product page) fixes the product; otherwise the customer may search for one.
 */
export default function StartChatDialog({
  open,
  onOpenChange,
  lockedProduct = null,
  loginNext,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lockedProduct?: ChatProductChoice | null;
  /** Where to return after login if the session expired mid-way. */
  loginNext: string;
}) {
  const { t } = useI18n();
  const copy = t.storeChat;
  const router = useRouter();
  const [picked, setPicked] = useState<ChatProductChoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [support, setSupport] = useState<ChatPresence | null>(null);

  const schema = useMemo(() => createChatMessageSchema(copy.validation), [copy.validation]);
  const form = useForm<ChatMessageValues>({ resolver: zodResolver(schema), defaultValues: { body: "" } });

  const product = lockedProduct ?? picked;

  useEffect(() => {
    if (!open) return;
    // Opening starts a fresh draft.
    form.reset({ body: "" });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPicked(null);
    setError(null);
  }, [open, form]);

  useEffect(() => {
    if (!open || product) return;
    let cancelled = false;
    apiFetch<ChatPresence>("/api/chat/support")
      .then((data) => {
        if (!cancelled) setSupport({ online: data.online, last_seen_at: data.last_seen_at });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, product]);

  async function onSubmit(values: ChatMessageValues) {
    setError(null);
    try {
      const data = await apiFetch<{ chat: StoreChat }>("/api/chat/conversations", {
        method: "POST",
        body: { ...(product ? { product_id: product.id } : {}), message: values.body },
      });
      onOpenChange(false);
      router.push(`/account/messages/${data.chat.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push(`/login?next=${encodeURIComponent(loginNext)}`);
        return;
      }
      setError(err instanceof ApiError ? err.message : copy.dialog.failed);
    }
  }

  const route = product
    ? product.shop
      ? format(copy.start.routeStore, { store: product.shop })
      : copy.start.routeStoreUnknown
    : copy.start.routeSupport;

  return (
    <Dialog open={open} onOpenChange={(next) => !form.formState.isSubmitting && onOpenChange(next)}>
      <DialogContent closeLabel={copy.dialog.close} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.start.title}</DialogTitle>
          <DialogDescription>{copy.start.description}</DialogDescription>
        </DialogHeader>

        {lockedProduct ? <ProductChip product={lockedProduct} /> : picked ? (
          <ProductChip product={picked} onRemove={() => setPicked(null)} removeLabel={copy.start.productRemove} />
        ) : (
          <ProductPicker onPick={setPicked} />
        )}

        <p className="m-0 flex flex-wrap items-center gap-2 rounded-lg bg-bg-subtle px-3 py-2 text-xs text-text-secondary">
          {product ? (
            <Store className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Headset className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{route}</span>
          {!product && support ? (
            <>
              <StorePresenceBadge online={support.online} />
              <span>{support.online ? copy.start.supportOnlineHint : copy.start.supportOfflineHint}</span>
            </>
          ) : null}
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
              <button type="button" onClick={() => onOpenChange(false)} disabled={form.formState.isSubmitting} className={GHOST}>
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
  );
}

export function ProductChip({
  product,
  onRemove,
  removeLabel,
}: {
  product: ChatProductChoice;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border-default bg-bg-base p-2.5">
      <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border-default bg-bg-subtle text-text-secondary">
        {product.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.image} alt="" className="size-full object-cover" />
        ) : (
          <Package className="size-5" aria-hidden="true" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-text-primary">{product.name}</span>
        {product.shop ? <span className="truncate text-xs text-text-secondary">{product.shop}</span> : null}
      </span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-text-secondary hover:bg-bg-subtle hover:text-text-primary"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/** Optional product search (header-search endpoint). Picking a product routes the chat to its store. */
export function ProductPicker({
  onPick,
  onlyShop,
}: {
  onPick: (product: ChatProductChoice) => void;
  /** Only list products sold by this store (name as the search returns it). */
  onlyShop?: string;
}) {
  const { t } = useI18n();
  const copy = t.storeChat.start;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchSuggestProduct[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const issue = searchQueryIssue(query);
  const ready = query.trim().length >= 2 && !issue;

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setState("loading");
      fetchSearchSuggestions(query.trim(), controller.signal)
        .then((data) => {
          setResults(data.products);
          setState("done");
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResults([]);
            setState("done");
          }
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, ready]);

  const shown = ready ? (onlyShop ? results.filter((r) => r.shop === onlyShop) : results) : [];

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="chat-product-search" className="text-xs font-medium text-text-secondary">
        {copy.productLabel}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
        <input
          id="chat-product-search"
          value={query}
          maxLength={80}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={copy.productSearch}
          autoComplete="off"
          className="h-10 w-full rounded-lg border border-border-default bg-bg-base pl-9 pr-3 text-sm text-text-primary outline-none transition-colors placeholder:text-text-secondary/70 focus:border-brand-primary"
        />
      </div>
      {query.trim() && !ready ? <p className="m-0 text-xs text-text-secondary">{copy.typeMore}</p> : null}
      {ready ? (
        state === "loading" && shown.length === 0 ? (
          <p className="m-0 text-xs text-text-secondary">{copy.searching}</p>
        ) : shown.length === 0 ? (
          <p className="m-0 text-xs text-text-secondary">{copy.noResults}</p>
        ) : (
          <ul className="m-0 flex max-h-44 list-none flex-col overflow-y-auto rounded-lg border border-border-default p-0">
            {shown.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onPick({ id: p.id, name: p.name, image: p.thumbnail, shop: p.shop })}
                  className="flex w-full cursor-pointer items-center gap-3 px-2.5 py-2 text-left hover:bg-bg-subtle"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border-default bg-bg-subtle text-text-secondary">
                    {p.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumbnail} alt="" className="size-full object-cover" />
                    ) : (
                      <Package className="size-4" aria-hidden="true" />
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm text-text-primary">{p.name}</span>
                    {p.shop ? <span className="truncate text-[11px] text-text-secondary">{p.shop}</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}

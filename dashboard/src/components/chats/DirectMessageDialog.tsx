import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Headset, Loader2, Search, SendHorizontal, Store, X } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import { CHAT_MESSAGE_MAX, type DirectTarget, type StoreChat } from "@/lib/storeChat";
import { directMessageSchema, type DirectMessageValues } from "@/lib/validators/storeChat";
import { findUnsafeInputReason } from "@/lib/validators/safeInput";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/** Someone already chosen (from the Users or Stores page), so the dialog skips the search. */
export type DirectMessageTarget = {
  id: string;
  name: string;
  /** Shown under the name, e.g. the store they own or their email. */
  hint?: string | null;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target?: DirectMessageTarget | null;
  /** Called after the message was sent (before navigating to the conversation). */
  onSent?: () => void;
};

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .map((p) => p[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?"
  );
}

function roleLabel(user: DirectTarget) {
  return user.role === "vendor" ? "Store owner" : "Shopper";
}

/**
 * Super admin / admin write first to a shopper or a store owner. The message lands in that person's
 * website-support chat and shows to them with a "Niyenin support" badge.
 */
export function DirectMessageDialog({ open, onOpenChange, target, onSent }: Props) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DirectTarget[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [picked, setPicked] = useState<DirectTarget | null>(null);

  const form = useForm<DirectMessageValues>({
    resolver: zodResolver(directMessageSchema),
    defaultValues: { user_id: target?.id ?? "", message: "" },
  });
  const length = useWatch({ control: form.control, name: "message" })?.length ?? 0;

  // Fresh form every time the dialog opens (or the chosen person changes).
  useEffect(() => {
    if (!open) return;
    form.reset({ user_id: target?.id ?? "", message: "" });
    setPicked(null);
    setQuery("");
    setResults([]);
    setSearchError(null);
  }, [open, target?.id, form]);

  // Search shoppers and store owners as you type.
  useEffect(() => {
    if (!open || target || picked) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearchError(null);
      return;
    }
    const unsafe = findUnsafeInputReason(q);
    if (unsafe) {
      setResults([]);
      setSearchError(unsafe);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      apiFetch<{ users: DirectTarget[] }>(`/api/chat/direct/targets?q=${encodeURIComponent(q)}`, { method: "GET" })
        .then((data) => {
          if (cancelled) return;
          setResults(data.users);
          setSearchError(null);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setSearchError(err instanceof ApiError ? err.message : "Could not search");
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open, target, picked]);

  function pick(user: DirectTarget | null) {
    setPicked(user);
    form.setValue("user_id", user?.id ?? "", { shouldValidate: Boolean(user) });
  }

  async function onSubmit(values: DirectMessageValues) {
    try {
      const data = await apiFetch<{ chat: StoreChat }>("/api/chat/direct", {
        method: "POST",
        body: values,
      });
      toast.success("Message sent as Niyenin support");
      onOpenChange(false);
      onSent?.();
      navigate(`/chats?c=${data.chat.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not send the message");
    }
  }

  const who = target ?? (picked ? { id: picked.id, name: picked.name, hint: picked.store_name ?? picked.email } : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Headset className="size-4 text-brand-primary" aria-hidden />
            Message as Niyenin support
          </DialogTitle>
          <DialogDescription>
            Write first to a shopper or a store owner. They see it with a “Niyenin support” badge, so they know it comes
            from the platform and not from a store.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <FormField
              control={form.control}
              name="user_id"
              render={() => (
                <FormItem>
                  <FormLabel>To</FormLabel>
                  {who ? (
                    <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2">
                      <Avatar className="size-9">
                        {picked?.avatar?.path ? <AvatarImage src={picked.avatar.path} alt="" /> : null}
                        <AvatarFallback>{initials(who.name)}</AvatarFallback>
                      </Avatar>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">{who.name}</span>
                        {who.hint ? <span className="truncate text-xs text-muted-foreground">{who.hint}</span> : null}
                      </span>
                      {target ? null : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={() => pick(null)}
                          aria-label="Choose someone else"
                        >
                          <X className="size-4" />
                        </Button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <FormControl>
                          <Input
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Search name, email, phone or store…"
                            maxLength={80}
                            autoComplete="off"
                            className="pl-9"
                          />
                        </FormControl>
                      </div>
                      <div className="max-h-52 overflow-y-auto rounded-xl border border-border/70">
                        {searching ? (
                          <p className="m-0 flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground">
                            <Loader2 className="size-4 animate-spin" /> Searching…
                          </p>
                        ) : searchError ? (
                          <p className="m-0 px-3 py-3 text-sm text-destructive" role="alert">
                            {searchError}
                          </p>
                        ) : query.trim().length < 2 ? (
                          <p className="m-0 px-3 py-3 text-sm text-muted-foreground">Type at least 2 letters.</p>
                        ) : results.length === 0 ? (
                          <p className="m-0 px-3 py-3 text-sm text-muted-foreground">No shoppers or store owners found.</p>
                        ) : (
                          <ul className="m-0 list-none p-0">
                            {results.map((user) => (
                              <li key={user.id}>
                                <button
                                  type="button"
                                  onClick={() => pick(user)}
                                  className="flex w-full cursor-pointer items-center gap-3 border-b border-border/50 px-3 py-2 text-left last:border-b-0 hover:bg-muted/60"
                                >
                                  <Avatar className="size-8">
                                    {user.avatar?.path ? <AvatarImage src={user.avatar.path} alt="" /> : null}
                                    <AvatarFallback>{initials(user.name)}</AvatarFallback>
                                  </Avatar>
                                  <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="truncate text-sm font-medium">{user.name}</span>
                                    <span className="truncate text-xs text-muted-foreground">
                                      {user.store_name ? (
                                        <span className="inline-flex items-center gap-1">
                                          <Store className="size-3" aria-hidden /> {user.store_name} ·{" "}
                                        </span>
                                      ) : null}
                                      {user.email}
                                    </span>
                                  </span>
                                  <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                                    {roleLabel(user)}
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Message</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={5}
                      maxLength={CHAT_MESSAGE_MAX}
                      placeholder="Write your message…"
                      className="resize-none"
                    />
                  </FormControl>
                  <FormDescription>
                    {length}/{CHAT_MESSAGE_MAX} · A shopper reads it under Messages on the website; a store owner
                    under Customer chats → Niyenin support.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting} className="gap-2">
                {form.formState.isSubmitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <SendHorizontal className="size-4" />
                )}
                Send message
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

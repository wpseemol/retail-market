import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    ArrowLeft,
    ExternalLink,
    Eye,
    Headset,
    Loader2,
    Lock,
    MessageCircle,
    MessageSquarePlus,
    Package,
    RefreshCw,
    SendHorizontal,
    Store,
    Trash2,
} from "lucide-react";
import { useAuthStore } from "@/store/auth";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { toast } from "sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { formatPriceAs } from "@/lib/priceFormats";
import {
    CHAT_MESSAGE_MAX,
    formatChatTime,
    productPageUrl,
    type ChatMessageProduct,
    type ChatEvent,
    type ChatMessage,
    type ChatSide,
    type StoreChat,
} from "@/lib/storeChat";
import {
    storeChatReplySchema,
    type StoreChatReplyValues,
} from "@/lib/validators/storeChat";
import { ChatDataDialog } from "@/components/chats/ChatDataDialog";
import { DirectMessageDialog } from "@/components/chats/DirectMessageDialog";
import { useStoreChatSocket } from "@/hooks/use-store-chat-socket";
import { AvatarPresetSvg, isAvatarPresetId } from "@/lib/avatarPresets";
import { useStableCallback } from "@/hooks/use-stable-callback";
import { PageHeader } from "@/components/dashboard/page-shell";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormMessage,
} from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const LIST_POLL_MS = 30_000;
const THREAD_POLL_MS = 5_000;
const TYPING_SHOW_MS = 4_000;
const TYPING_SEND_MS = 2_500;

type ThreadResponse = { chat: StoreChat; messages: ChatMessage[] };

function initials(name: string) {
    return name
        .split(/\s+/)
        .map((p) => p[0] ?? "")
        .join("")
        .slice(0, 2)
        .toUpperCase();
}

function CustomerAvatar({
    chat,
    className,
}: {
    chat: StoreChat;
    className?: string;
}) {
    const preset = chat.customer.avatar_preset;
    return (
        <Avatar className={className}>
            {chat.customer.avatar?.path ? (
                <AvatarImage src={chat.customer.avatar.path} alt="" />
            ) : null}
            {!chat.customer.avatar?.path &&
            preset &&
            isAvatarPresetId(preset) ? (
                <AvatarPresetSvg id={preset} className="size-full" />
            ) : (
                <AvatarFallback>
                    {initials(chat.customer.name) || "?"}
                </AvatarFallback>
            )}
        </Avatar>
    );
}

/** Product details inside a conversation: photo, name, price and a link to the storefront page. */
function ProductMessageCard({ product }: { product: ChatMessageProduct }) {
    const hasOffer =
        product.compare_at_price !== null &&
        product.compare_at_price > product.price;
    return (
        <a
            href={productPageUrl(product.slug)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full max-w-72 items-center gap-3 rounded-xl border border-border bg-card p-2.5 text-left shadow-sm transition-colors hover:border-brand-primary/60"
        >
            {product.thumbnail?.path ? (
                <img
                    src={product.thumbnail.path}
                    alt=""
                    className="size-14 shrink-0 rounded-lg border border-border/60 bg-background object-contain"
                />
            ) : (
                <span className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted">
                    <Package
                        className="size-5 text-muted-foreground"
                        aria-hidden
                    />
                </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="line-clamp-2 text-sm font-medium leading-snug">
                    {product.name}
                </span>
                <span className="flex items-baseline gap-1.5">
                    <span className="text-sm font-semibold text-brand-primary">
                        {formatPriceAs(product.price, "symbol_before")}
                    </span>
                    {hasOffer ? (
                        <span className="text-xs text-muted-foreground line-through">
                            {formatPriceAs(
                                product.compare_at_price ?? 0,
                                "symbol_before",
                            )}
                        </span>
                    ) : null}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                    Open product <ExternalLink className="size-3" aria-hidden />
                </span>
            </span>
        </a>
    );
}

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/g;

/** Message text with plain http(s) links made clickable (everything else stays text). */
function MessageText({ text, onDark }: { text: string; onDark: boolean }) {
    return (
        <>
            {text.split(URL_PATTERN).map((part, i) =>
                i % 2 === 1 ? (
                    <a
                        key={i}
                        href={part}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                            "break-all underline underline-offset-2",
                            onDark ? "text-white" : "text-brand-primary",
                        )}
                    >
                        {part}
                    </a>
                ) : (
                    part
                ),
            )}
        </>
    );
}

/** Small "Niyenin support" pill that marks messages written by the platform, not by a store. */
function SupportBadge({ className }: { className?: string }) {
    return (
        <span
            title="Sent by the Niyenin support team, not by the store"
            className={cn(
                "inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white",
                className,
            )}
        >
            <Headset className="size-3" aria-hidden />
            Niyenin support
        </span>
    );
}

/** Round icon used instead of a shopper photo for the "Niyenin support" thread a store owner sees. */
function SupportAvatar({ className }: { className?: string }) {
    return (
        <span
            className={cn(
                "flex shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white",
                className,
            )}
        >
            <Headset className="size-1/2" aria-hidden />
        </span>
    );
}

/** Store owners / helpers answer shoppers here. Live over WebSocket; polls if sockets are blocked. */
export default function StoreChatsPage() {
    const [params, setParams] = useSearchParams();
    const role = useAuthStore((s) => s.user?.role);
    const isModerator = role === "moderator";
    const isPlatformStaff = role === "super_admin" || role === "admin";
    const isVendor = role === "vendor";
    const activeId = params.get("c");
    const [directOpen, setDirectOpen] = useState(false);
    const [chats, setChats] = useState<StoreChat[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [typingChat, setTypingChat] = useState<string | null>(null);
    const typingTimer = useRef<number | undefined>(undefined);
    const [incoming, setIncoming] = useState<{
        chatId: string;
        message: ChatMessage;
        nonce: number;
    } | null>(null);

    const chatsRef = useRef<StoreChat[] | null>(null);
    const activeIdRef = useRef<string | null>(null);
    useEffect(() => {
        chatsRef.current = chats;
        activeIdRef.current = activeId;
    }, [chats, activeId]);

    const loadList = useCallback(async () => {
        let teamError: unknown = null;
        const [team, support] = await Promise.all([
            apiFetch<{ chats: StoreChat[] }>(
                "/api/chat/conversations?as=store",
                {
                    method: "GET",
                },
            ).catch((err: unknown) => {
                teamError = err;
                return { chats: [] as StoreChat[] };
            }),
            // A store owner can be written to by Niyenin support: those chats use the shopper side.
            isVendor
                ? apiFetch<{ chats: StoreChat[] }>(
                      "/api/chat/conversations?as=customer",
                      { method: "GET" },
                  ).catch(() => ({ chats: [] as StoreChat[] }))
                : Promise.resolve({ chats: [] as StoreChat[] }),
        ]);
        const known = new Set(team.chats.map((c) => c.id));
        const fromSupport = support.chats
            .filter((c) => c.kind === "support" && !known.has(c.id))
            .map((c) => ({ ...c, viewAs: "customer" as const }));
        if (teamError && fromSupport.length === 0) {
            setError(
                teamError instanceof ApiError
                    ? teamError.message
                    : "Could not load customer chats",
            );
            return;
        }
        setChats(
            [...team.chats, ...fromSupport].sort((a, b) =>
                b.last_message_at.localeCompare(a.last_message_at),
            ),
        );
        setError(null);
    }, [isVendor]);

    useEffect(() => {
        void loadList();
        const timer = window.setInterval(() => {
            if (!document.hidden) void loadList();
        }, LIST_POLL_MS);
        return () => window.clearInterval(timer);
    }, [loadList]);

    const onEvent = useCallback(
        (event: ChatEvent) => {
            if (event.type === "message") {
                setIncoming({
                    chatId: event.chat_id,
                    message: event.message,
                    nonce: Date.now(),
                });
                void loadList();
            } else if (event.type === "read") {
                void loadList();
            } else if (event.type === "closed") {
                // The shopper deleted the conversation. Admins keep a closed copy; the store team
                // and moderators no longer see it, so leave it if it is open.
                void loadList();
                if (!isPlatformStaff && activeIdRef.current === event.chat_id) {
                    toast.info("The shopper deleted this conversation.");
                    setParams({});
                }
            } else if (event.type === "typing") {
                // Show typing only from the other side of that conversation.
                const mine = chatsRef.current?.find(
                    (c) => c.id === event.chat_id,
                )?.viewAs;
                const other = mine === "customer" ? "store" : "customer";
                if (event.side !== other) return;
                setTypingChat(event.chat_id);
                window.clearTimeout(typingTimer.current);
                typingTimer.current = window.setTimeout(
                    () => setTypingChat(null),
                    TYPING_SHOW_MS,
                );
            }
        },
        [loadList, isPlatformStaff, setParams],
    );
    const { status, send } = useStoreChatSocket(onEvent);

    useEffect(() => () => window.clearTimeout(typingTimer.current), []);

    const markedRead = useStableCallback(() => void loadList());

    async function refresh() {
        setRefreshing(true);
        await loadList();
        setRefreshing(false);
    }

    const active = chats?.find((c) => c.id === activeId) ?? null;

    return (
        <div className="flex flex-col gap-5">
            <PageHeader
                title="Customer chats"
                description={
                    isModerator
                        ? "Customers who start a chat without picking a product land here. You show as online to them while this dashboard is open. Your replies show with a “Niyenin support” badge."
                        : isPlatformStaff
                          ? "Every conversation between shoppers and stores — product questions, store chats and support. You can read and answer them all, or write first with New message. Your replies show with a “Niyenin support” badge."
                          : "Shoppers who message your store or ask about your products appear here. Messages from the Niyenin support team show with a “Niyenin support” badge. You show as online to them while this dashboard is open."
                }
                actions={
                    <>
                        {isPlatformStaff ? (
                            <Button
                                size="sm"
                                onClick={() => setDirectOpen(true)}
                                className="gap-1.5"
                            >
                                <MessageSquarePlus className="size-4" /> New
                                message
                            </Button>
                        ) : null}
                        {isPlatformStaff ? <ChatDataDialog /> : null}
                        <span
                            className={cn(
                                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                                status === "live"
                                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                    : "border-border bg-muted text-muted-foreground",
                            )}
                            role="status"
                        >
                            <span
                                className={cn(
                                    "size-2 rounded-full",
                                    status === "live"
                                        ? "bg-emerald-500"
                                        : "bg-muted-foreground/50",
                                )}
                            />
                            {status === "live"
                                ? "You are online"
                                : status === "polling"
                                  ? "Online (fallback mode)"
                                  : "Connecting…"}
                        </span>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void refresh()}
                            disabled={refreshing}
                            className="gap-1.5"
                        >
                            <RefreshCw
                                className={
                                    refreshing
                                        ? "size-4 animate-spin"
                                        : "size-4"
                                }
                            />{" "}
                            Refresh
                        </Button>
                    </>
                }
            />

            <div className="grid min-h-[60vh] gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
                <aside
                    className={cn(
                        "overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm",
                        activeId && "hidden lg:block",
                    )}
                    aria-label="Conversations"
                >
                    {chats === null && !error ? (
                        <div className="flex flex-col gap-2 p-3">
                            {[0, 1, 2, 3].map((i) => (
                                <Skeleton key={i} className="h-16 w-full" />
                            ))}
                        </div>
                    ) : error && !chats ? (
                        <p
                            className="p-5 text-sm text-destructive"
                            role="alert"
                        >
                            {error}
                        </p>
                    ) : chats && chats.length > 0 ? (
                        <ul className="m-0 flex max-h-[70vh] list-none flex-col overflow-y-auto p-0">
                            {chats.map((chat) => (
                                <li key={chat.id}>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setParams({ c: chat.id })
                                        }
                                        className={cn(
                                            "flex w-full cursor-pointer items-center gap-3 border-b border-border/60 px-3.5 py-3 text-left transition-colors hover:bg-muted/60",
                                            chat.id === activeId && "bg-muted",
                                        )}
                                    >
                                        {chat.viewAs === "customer" ? (
                                            <SupportAvatar className="size-10" />
                                        ) : (
                                            <CustomerAvatar
                                                chat={chat}
                                                className="size-10"
                                            />
                                        )}
                                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                            <span className="flex items-center justify-between gap-2">
                                                <span
                                                    className={cn(
                                                        "truncate text-sm",
                                                        chat.unread > 0
                                                            ? "font-semibold"
                                                            : "font-medium",
                                                    )}
                                                >
                                                    {chat.viewAs === "customer"
                                                        ? "Niyenin support"
                                                        : chat.customer.name}
                                                </span>
                                                <span className="shrink-0 text-[11px] text-muted-foreground">
                                                    {formatChatTime(
                                                        chat.last_message_at,
                                                    )}
                                                </span>
                                            </span>
                                            {isPlatformStaff ? (
                                                <span className="flex items-center gap-1 truncate text-[11px] text-brand-primary">
                                                    {chat.product ? (
                                                        <Package
                                                            className="size-3 shrink-0"
                                                            aria-hidden
                                                        />
                                                    ) : (
                                                        <Store
                                                            className="size-3 shrink-0"
                                                            aria-hidden
                                                        />
                                                    )}
                                                    <span className="truncate">
                                                        {chat.product
                                                            ? chat.product.name
                                                            : chat.store.name}
                                                    </span>
                                                </span>
                                            ) : null}
                                            <span className="flex items-center justify-between gap-2">
                                                <span className="truncate text-xs text-muted-foreground">
                                                    {typingChat === chat.id
                                                        ? "typing…"
                                                        : (chat.preview ?? "")}
                                                </span>
                                                {chat.closed ? (
                                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                                        <Lock
                                                            className="size-2.5"
                                                            aria-hidden
                                                        />
                                                        Closed
                                                    </span>
                                                ) : null}
                                                {chat.unread > 0 ? (
                                                    <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-primary px-1.5 text-[11px] font-semibold text-white">
                                                        {chat.unread}
                                                    </span>
                                                ) : null}
                                            </span>
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                            <MessageCircle
                                className="size-8 text-muted-foreground"
                                aria-hidden
                            />
                            <p className="m-0 text-sm font-medium">
                                No customer chats yet
                            </p>
                            <p className="m-0 text-sm text-muted-foreground">
                                {isModerator
                                    ? "When a customer starts a chat without selecting a product, it shows up here."
                                    : "When a shopper chats from your store page or from one of your product pages, the conversation shows up here."}
                            </p>
                        </div>
                    )}
                </aside>

                <section
                    className={cn(
                        "min-w-0 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm",
                        !activeId &&
                            "hidden lg:flex lg:items-center lg:justify-center",
                    )}
                >
                    {activeId && (chats !== null || error) ? (
                        <ChatThread
                            key={`${activeId}:${active?.viewAs ?? "store"}`}
                            chatId={activeId}
                            viewAs={active?.viewAs ?? "store"}
                            isStaff={isPlatformStaff || isModerator}
                            summary={active}
                            socketLive={status === "live"}
                            typing={typingChat === activeId}
                            incoming={
                                incoming && incoming.chatId === activeId
                                    ? incoming
                                    : null
                            }
                            sendFrame={send}
                            onBack={() => setParams({})}
                            onDeleted={() => {
                                setParams({});
                                void loadList();
                            }}
                            onRead={markedRead}
                        />
                    ) : (
                        <p className="m-0 px-6 py-16 text-center text-sm text-muted-foreground">
                            {activeId
                                ? "Loading…"
                                : "Select a conversation to reply."}
                        </p>
                    )}
                </section>
            </div>
            <DirectMessageDialog
                open={directOpen}
                onOpenChange={setDirectOpen}
                onSent={() => void loadList()}
            />
        </div>
    );
}

function ChatThread({
    chatId,
    viewAs,
    isStaff,
    summary,
    socketLive,
    typing,
    incoming,
    sendFrame,
    onBack,
    onDeleted,
    onRead,
}: {
    chatId: string;
    /** `store` = the store team / platform staff; `customer` = a store owner reading Niyenin support. */
    viewAs: ChatSide;
    /** Moderator / admin / super admin: website-support messages are theirs. */
    isStaff: boolean;
    summary: StoreChat | null;
    socketLive: boolean;
    typing: boolean;
    incoming: { message: ChatMessage; nonce: number } | null;
    sendFrame: (frame: Record<string, unknown>) => void;
    onBack: () => void;
    /** A store owner deleted their website-support conversation. */
    onDeleted: () => void;
    onRead: () => void;
}) {
    const [chat, setChat] = useState<StoreChat | null>(summary);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const lastId = useRef(0);
    const bottomRef = useRef<HTMLDivElement>(null);
    const shown = useRef(0);
    const typingThrottled = useRef(false);
    const confirm = useConfirm();
    const [deleting, setDeleting] = useState(false);

    const form = useForm<StoreChatReplyValues>({
        resolver: zodResolver(storeChatReplySchema),
        defaultValues: { body: "" },
    });
    const length =
        useWatch({ control: form.control, name: "body" })?.length ?? 0;

    const merge = useCallback((list: ChatMessage[], replace = false) => {
        setMessages((prev) => {
            const base = replace ? [] : prev;
            const known = new Set(base.map((m) => m.id));
            const fresh = list.filter((m) => !known.has(m.id));
            const next = fresh.length ? [...base, ...fresh] : base;
            const last = next[next.length - 1];
            lastId.current = last ? Number(last.id) : 0;
            return next;
        });
    }, []);

    // A fresh `onRead` per render would re-create `load` and re-run the load effect forever
    // (request storm → rate limit → "Could not load this conversation"). Keep it stable.
    const onReadStable = useStableCallback(onRead);

    const load = useCallback(
        (mode: "full" | "poll") => {
            const after = mode === "poll" ? lastId.current : 0;
            return apiFetch<ThreadResponse>(
                `/api/chat/conversations/${chatId}?as=${viewAs}&after=${after}`,
                { method: "GET" },
            )
                .then((data) => {
                    setChat(data.chat);
                    merge(data.messages, mode === "full");
                    setError(null);
                    if (mode === "full" || data.messages.length > 0)
                        onReadStable();
                })
                .catch((err: unknown) => {
                    if (mode === "full") {
                        setError(
                            err instanceof ApiError && err.status === 404
                                ? "This conversation was not found."
                                : "Could not load this conversation.",
                        );
                    }
                })
                .finally(() => {
                    if (mode === "full") setLoading(false);
                });
        },
        [chatId, viewAs, merge, onReadStable],
    );

    useEffect(() => {
        void load("full");
    }, [load]);

    const seenNonce = useRef(0);
    useEffect(() => {
        if (!incoming || incoming.nonce === seenNonce.current) return;
        seenNonce.current = incoming.nonce;
        merge([incoming.message]);
        // Viewing the thread means it is read; the poll marks it read server-side.
        if (incoming.message.side !== viewAs) void load("poll");
    }, [incoming, load, merge, viewAs]);

    useEffect(() => {
        if (socketLive) return;
        const timer = window.setInterval(() => {
            if (!document.hidden) void load("poll");
        }, THREAD_POLL_MS);
        return () => window.clearInterval(timer);
    }, [load, socketLive]);

    useEffect(() => {
        if (messages.length !== shown.current) {
            bottomRef.current?.scrollIntoView({
                behavior: shown.current === 0 ? "auto" : "smooth",
                block: "end",
            });
            shown.current = messages.length;
        }
    }, [messages.length]);

    async function onSubmit(values: StoreChatReplyValues) {
        try {
            const data = await apiFetch<{ message: ChatMessage }>(
                `/api/chat/conversations/${chatId}/messages?as=${viewAs}`,
                {
                    method: "POST",
                    body: { body: values.body },
                },
            );
            merge([data.message]);
            form.reset({ body: "" });
            onReadStable();
        } catch (err) {
            if (err instanceof ApiError && err.status === 409) onReadStable();
            toast.error(
                err instanceof ApiError
                    ? err.message
                    : "Could not send the message",
            );
        }
    }

    async function onDeleteChat() {
        const ok = await confirm({
            title: "Delete this conversation with Niyenin support?",
            description:
                "It disappears from your dashboard and you will not see these messages again. Niyenin admins keep a private copy for a limited time for review, then it is removed automatically. This cannot be undone.",
            confirmLabel: "Delete conversation",
        });
        if (!ok) return;
        setDeleting(true);
        try {
            await apiFetch(`/api/chat/conversations/${chatId}`, {
                method: "DELETE",
            });
            toast.success("Conversation deleted");
            onDeleted();
        } catch (err) {
            toast.error(
                err instanceof ApiError
                    ? err.message
                    : "Could not delete the conversation",
            );
        } finally {
            setDeleting(false);
        }
    }

    function notifyTyping() {
        if (typingThrottled.current) return;
        typingThrottled.current = true;
        window.setTimeout(() => {
            typingThrottled.current = false;
        }, TYPING_SEND_MS);
        sendFrame({ type: "typing", chat_id: chatId });
    }

    if (loading) {
        return <Skeleton className="m-4 h-96 w-full" />;
    }
    // The shopper deleted the conversation → closed (the list's live state wins over this thread's last load).
    const closed = Boolean(summary?.closed ?? chat?.closed);
    if (error || !chat) {
        return (
            <div className="flex flex-col items-start gap-3 p-6">
                <p className="m-0 text-sm text-destructive" role="alert">
                    {error ?? "Conversation not found."}
                </p>
                <Button variant="outline" size="sm" onClick={onBack}>
                    Back
                </Button>
            </div>
        );
    }

    return (
        <div className="flex w-full min-w-0 flex-col">
            <header className="flex items-center gap-3 border-b border-border/60 px-4 py-3">
                <Button
                    variant="ghost"
                    size="icon"
                    className="lg:hidden"
                    onClick={onBack}
                    aria-label="Back to conversations"
                >
                    <ArrowLeft className="size-4" />
                </Button>
                {viewAs === "customer" ? (
                    <SupportAvatar className="size-10" />
                ) : (
                    <CustomerAvatar chat={chat} className="size-10" />
                )}
                <div className="min-w-0">
                    <h2 className="m-0 truncate text-base font-semibold">
                        {viewAs === "customer"
                            ? "Niyenin support"
                            : chat.customer.name}
                    </h2>
                    <p className="m-0 text-xs text-muted-foreground">
                        {typing
                            ? "typing…"
                            : closed
                              ? "Customer · Closed"
                              : viewAs === "customer"
                                ? "The platform team writes to you here — reply below"
                                : "Customer"}
                    </p>
                </div>
                {viewAs === "customer" ? (
                    <Button
                        variant="outline"
                        size="sm"
                        className="ml-auto gap-1.5"
                        disabled={deleting}
                        onClick={() => void onDeleteChat()}
                    >
                        {deleting ? (
                            <Loader2 className="size-4 animate-spin" />
                        ) : (
                            <Trash2 className="size-4" />
                        )}
                        Delete chat
                    </Button>
                ) : null}
            </header>

            {closed ? (
                <div
                    className="flex items-start gap-2 border-b border-border/60 bg-muted px-4 py-2.5 text-xs"
                    role="status"
                >
                    <Lock
                        className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden
                    />
                    <span className="text-muted-foreground">
                        <span className="font-medium text-foreground">
                            Chat closed.
                        </span>{" "}
                        The shopper or store owner deleted this conversation
                        {(summary?.closed_at ?? chat.closed_at)
                            ? ` on ${formatChatTime(summary?.closed_at ?? chat.closed_at ?? "")}`
                            : ""}
                        . Only admins and super admins can still see it; it is
                        removed automatically later. It opens again if they
                        write to you.
                    </span>
                </div>
            ) : null}

            {chat.oversight ? (
                <div className="flex items-center gap-2 border-b border-border/60 bg-amber-500/10 px-4 py-2 text-xs">
                    <Eye
                        className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                        aria-hidden
                    />
                    <span className="text-muted-foreground">
                        {chat.kind === "support"
                            ? "Support chat"
                            : "Store chat"}{" "}
                        ·
                    </span>
                    <span className="truncate font-medium">
                        {chat.store.name}
                    </span>
                    <span className="text-muted-foreground">
                        — you see it as platform staff; your replies are marked
                        “Niyenin support”, so the shopper knows they are not
                        from the store.
                    </span>
                </div>
            ) : null}

            {chat.product ? (
                <div className="flex items-center gap-3 border-b border-border/60 bg-brand-tint/30 px-4 py-2.5 text-xs">
                    {chat.product.thumbnail?.path ? (
                        <img
                            src={chat.product.thumbnail.path}
                            alt=""
                            className="size-10 shrink-0 rounded-md border border-border/60 bg-background object-contain"
                        />
                    ) : (
                        <Package
                            className="size-4 shrink-0 text-brand-primary"
                            aria-hidden
                        />
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-muted-foreground">
                            Asking about
                        </span>
                        <span className="truncate text-sm font-medium">
                            {chat.product.name}
                        </span>
                    </span>
                    <a
                        href={productPageUrl(chat.product.slug)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1.5 font-medium text-brand-primary transition-colors hover:bg-muted"
                    >
                        Open product{" "}
                        <ExternalLink className="size-3" aria-hidden />
                    </a>
                </div>
            ) : null}

            <div className="max-h-[52vh] min-h-64 flex-1 overflow-y-auto bg-muted/30 p-4">
                <ol
                    className="m-0 flex list-none flex-col gap-3 p-0"
                    aria-live="polite"
                >
                    {messages.map((m) => {
                        // Website-support messages are "mine" only for staff; a store owner sees them as incoming.
                        const mine =
                            viewAs === "customer"
                                ? m.side === "customer"
                                : m.side === "store" && (!m.staff || isStaff);
                        const fromSupport =
                            Boolean(m.staff) ||
                            (viewAs === "customer" && m.side === "store");
                        return (
                            <li
                                key={m.id}
                                className={cn(
                                    "flex flex-col gap-1",
                                    mine ? "items-end" : "items-start",
                                )}
                            >
                                {m.product ? (
                                    <ProductMessageCard product={m.product} />
                                ) : null}
                                {m.body ? (
                                    <div
                                        className={cn(
                                            "max-w-[85%] whitespace-pre-wrap wrap-break-word rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm",
                                            fromSupport
                                                ? cn(
                                                      "bg-indigo-600 text-white",
                                                      mine
                                                          ? "rounded-br-sm"
                                                          : "rounded-bl-sm",
                                                  )
                                                : mine
                                                  ? "rounded-br-sm bg-brand-primary text-white"
                                                  : "rounded-bl-sm border border-border bg-card text-foreground",
                                        )}
                                    >
                                        <MessageText
                                            text={m.body}
                                            onDark={mine || fromSupport}
                                        />
                                    </div>
                                ) : null}
                                <span className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
                                    {fromSupport ? (
                                        <SupportBadge />
                                    ) : m.side === "store" ? (
                                        chat.oversight ? (
                                            chat.store.name
                                        ) : (
                                            "Your store"
                                        )
                                    ) : viewAs === "customer" ? (
                                        "You"
                                    ) : (
                                        chat.customer.name
                                    )}{" "}
                                    · {formatChatTime(m.created_at)}
                                </span>
                            </li>
                        );
                    })}
                    <div ref={bottomRef} />
                </ol>
            </div>

            {closed ? (
                <p className="m-0 border-t border-border/60 px-4 py-4 text-center text-sm text-muted-foreground">
                    This chat is closed — you cannot reply.
                </p>
            ) : (
                <Form {...form}>
                    <form
                        onSubmit={form.handleSubmit(onSubmit)}
                        className="flex flex-col gap-2 border-t border-border/60 p-4"
                        noValidate
                    >
                        <FormField
                            control={form.control}
                            name="body"
                            render={({ field }) => (
                                <FormItem>
                                    <FormControl>
                                        <Textarea
                                            {...field}
                                            rows={3}
                                            maxLength={CHAT_MESSAGE_MAX}
                                            placeholder="Write a reply…"
                                            aria-label="Reply"
                                            className="resize-none"
                                            onChange={(event) => {
                                                field.onChange(event);
                                                notifyTyping();
                                            }}
                                            onKeyDown={(event) => {
                                                if (
                                                    event.key === "Enter" &&
                                                    (event.metaKey ||
                                                        event.ctrlKey)
                                                ) {
                                                    event.preventDefault();
                                                    void form.handleSubmit(
                                                        onSubmit,
                                                    )();
                                                }
                                            }}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs tabular-nums text-muted-foreground">
                                {length}/{CHAT_MESSAGE_MAX}{" "}
                                <span className="ml-2 hidden sm:inline">
                                    Ctrl + Enter to send
                                </span>
                            </span>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={form.formState.isSubmitting}
                                className="gap-2"
                            >
                                {form.formState.isSubmitting ? (
                                    <Loader2 className="size-4 animate-spin" />
                                ) : (
                                    <SendHorizontal className="size-4" />
                                )}
                                Send
                            </Button>
                        </div>
                    </form>
                </Form>
            )}
        </div>
    );
}

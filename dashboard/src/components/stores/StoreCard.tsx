import { Link } from "react-router-dom";
import { MessageSquarePlus, Palette, Pencil, Store } from "lucide-react";
import type { Shop, ShopStatus } from "@/lib/shops";
import { shopStatusLabel } from "@/lib/shops";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type StoreView = "grid" | "list";

const STATUS_STYLE: Record<ShopStatus, { pill: string; dot: string }> = {
    active: {
        pill: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        dot: "bg-emerald-500",
    },
    pending: {
        pill: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
        dot: "bg-amber-500",
    },
    inactive: {
        pill: "bg-muted text-muted-foreground",
        dot: "bg-muted-foreground/60",
    },
    suspended: {
        pill: "bg-orange-500/10 text-orange-700 dark:text-orange-400",
        dot: "bg-orange-500",
    },
    banned: {
        pill: "bg-destructive/10 text-destructive",
        dot: "bg-destructive",
    },
};

const THEME_LABEL = {
    classic: "Classic",
    marketplace: "Marketplace",
    showcase: "Showcase",
} as const;

function StatusPill({ status }: { status: ShopStatus }) {
    const style = STATUS_STYLE[status] ?? STATUS_STYLE.inactive;
    return (
        <span
            className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                style.pill,
            )}
        >
            <span aria-hidden className={cn("size-1.5 rounded-full", style.dot)} />
            {shopStatusLabel(status)}
        </span>
    );
}

function MineChip() {
    return (
        <span className="inline-flex shrink-0 items-center rounded-full bg-brand-primary px-2 py-0.5 text-[11px] font-semibold text-white">
            My store
        </span>
    );
}

function StoreLogo({ store, className }: { store: Shop; className?: string }) {
    return (
        <span
            className={cn(
                "flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-card text-muted-foreground",
                className,
            )}
        >
            {store.logo?.path ? (
                <img src={store.logo.path} alt="" className="size-full object-cover" />
            ) : (
                <Store className="size-1/2" />
            )}
        </span>
    );
}

function ownerLabel(store: Shop, mine: boolean) {
    if (mine) return "You";
    return store.user ? `${store.user.first_name} ${store.user.last_name}`.trim() : null;
}

type StoreCardProps = {
    store: Shop;
    mine: boolean;
    view: StoreView;
    canEdit: boolean;
    showOwner: boolean;
    /** Super admin / admin: write first to the store owner as Niyenin support. */
    onMessage?: (store: Shop) => void;
};

function StoreActions({
    store,
    canEdit,
    compact,
    onMessage,
}: {
    store: Shop;
    canEdit: boolean;
    compact?: boolean;
    onMessage?: (store: Shop) => void;
}) {
    return (
        <div className="flex shrink-0 items-center gap-1.5">
            {onMessage ? (
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className={compact ? "h-8 flex-1" : "h-8"}
                    onClick={() => onMessage(store)}
                    title="Message the store owner as Niyenin support"
                >
                    <MessageSquarePlus className="size-3" />
                    Message
                </Button>
            ) : null}
            {canEdit ? (
                <Button asChild size="sm" variant="outline" className={compact ? "h-8 flex-1" : "h-8"}>
                    <Link to={`/stores/${store.slug}`}>
                        <Pencil className="size-3" />
                        Edit
                    </Link>
                </Button>
            ) : null}
            <Button
                asChild
                size="sm"
                variant={canEdit ? "ghost" : "outline"}
                className={compact ? "h-8 flex-1" : "h-8"}
            >
                <Link to={`/stores/${store.slug}/design`}>
                    <Palette className="size-3" />
                    Design
                </Link>
            </Button>
        </div>
    );
}

/** Compact store tile (grid) or one-line row (list). */
export function StoreCard({ store, mine, view, canEdit, showOwner, onMessage }: StoreCardProps) {
    const href = canEdit ? `/stores/${store.slug}` : `/stores/${store.slug}/design`;
    const owner = showOwner ? ownerLabel(store, mine) : null;
    const theme = store.storefront_theme ? THEME_LABEL[store.storefront_theme] : null;

    if (view === "list") {
        return (
            <li
                className={cn(
                    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-3 py-2.5 transition-colors hover:bg-muted/40 sm:px-4 md:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_auto] lg:grid-cols-[minmax(0,1fr)_10rem_6.5rem_6.5rem_auto]",
                    mine && "bg-brand-tint/30",
                )}
            >
                <Link to={href} className="flex min-w-0 items-center gap-3">
                    <StoreLogo store={store} className="size-10" />
                    <span className="min-w-0">
                        <span className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold tracking-tight">
                                {store.shop_name}
                            </span>
                            {mine ? <MineChip /> : null}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                            /stores/{store.slug}
                        </span>
                    </span>
                </Link>
                <span className="hidden min-w-0 text-xs lg:block">
                    {owner ? (
                        <>
                            <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                                Owner
                            </span>
                            <span className="block truncate font-medium">{owner}</span>
                        </>
                    ) : null}
                </span>
                <span className="hidden min-w-0 text-xs md:block">
                    {theme ? (
                        <>
                            <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                                Page style
                            </span>
                            <span className="block truncate font-medium">{theme}</span>
                        </>
                    ) : null}
                </span>
                <span className="hidden md:block">
                    <StatusPill status={store.status} />
                </span>
                <span className="flex items-center justify-end gap-2">
                    <span className="md:hidden">
                        <StatusPill status={store.status} />
                    </span>
                    <StoreActions store={store} canEdit={canEdit} onMessage={onMessage} />
                </span>
            </li>
        );
    }

    return (
        <li>
            <div
                className={cn(
                    "group flex h-full flex-col overflow-hidden rounded-xl border bg-card transition-all hover:shadow-md",
                    mine
                        ? "border-brand-primary/40 ring-1 ring-brand-primary/15"
                        : "border-border/80 hover:border-brand-primary/30",
                )}
            >
                <Link
                    to={href}
                    className="relative block h-16 bg-linear-to-br from-[#002603] via-[#0a4a10] to-brand-primary"
                >
                    {store.banner?.path ? (
                        <img
                            src={store.banner.path}
                            alt=""
                            className="size-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
                        />
                    ) : null}
                </Link>
                <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
                    <div className="relative z-10 -mt-6 flex items-end justify-between gap-2">
                        <StoreLogo store={store} className="size-12 border-2 border-card shadow-sm" />
                        <div className="flex items-center gap-1.5 pb-0.5">
                            {mine ? <MineChip /> : null}
                            <StatusPill status={store.status} />
                        </div>
                    </div>
                    <div className="min-w-0">
                        <Link
                            to={href}
                            className="block truncate text-sm font-semibold tracking-tight hover:text-brand-primary"
                        >
                            {store.shop_name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">/stores/{store.slug}</p>
                    </div>
                    {owner || theme ? (
                        <dl className="grid grid-cols-2 gap-2 border-t border-border/60 pt-2.5 text-xs">
                            {owner ? (
                                <div className="min-w-0">
                                    <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                                        Owner
                                    </dt>
                                    <dd className="truncate font-medium">{owner}</dd>
                                </div>
                            ) : null}
                            {theme ? (
                                <div className="min-w-0">
                                    <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                                        Page style
                                    </dt>
                                    <dd className="truncate font-medium">{theme}</dd>
                                </div>
                            ) : null}
                        </dl>
                    ) : null}
                    <div className="mt-auto">
                        <StoreActions store={store} canEdit={canEdit} compact onMessage={onMessage} />
                    </div>
                </div>
            </div>
        </li>
    );
}

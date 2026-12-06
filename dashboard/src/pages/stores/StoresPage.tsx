import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, LayoutGrid, List, Plus, Search, Store, Users } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import { STORE_EDIT_ROLES, STORE_MANAGE_ROLES } from "@/lib/rbac";
import type { Shop } from "@/lib/shops";
import { StoreCard, type StoreView } from "@/components/stores/StoreCard";
import {
    DirectMessageDialog,
    type DirectMessageTarget,
} from "@/components/chats/DirectMessageDialog";
import { useAuthStore } from "@/store/auth";
import { PageHeader } from "@/components/dashboard/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const VIEW_KEY = "niyenin.stores.view";

/** Store catalog — routes stay under `/stores`. */
export function StoresPage() {
    const navigate = useNavigate();
    const { token, user } = useAuthStore();
    const isSuper = user?.role === "super_admin";
    const isVendor = user?.role === "vendor";
    const isAdmin = user?.role === "admin";
    const isModerator = user?.role === "moderator";
    const canManage = Boolean(user && STORE_MANAGE_ROLES.includes(user.role));
    const canEditStore = Boolean(user && STORE_EDIT_ROLES.includes(user.role));
    const seesAll = isSuper || isAdmin || isModerator;
    const canMessageOwner = isSuper || isAdmin;
    const [messageTarget, setMessageTarget] =
        useState<DirectMessageTarget | null>(null);

    const [stores, setStores] = useState<Shop[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [q, setQ] = useState("");
    const [searchDraft, setSearchDraft] = useState("");
    const [view, setView] = useState<StoreView>(() =>
        localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid",
    );

    function changeView(next: StoreView) {
        setView(next);
        localStorage.setItem(VIEW_KEY, next);
    }

    useEffect(() => {
        if (!token) return;
        let cancelled = false;

        async function load() {
            setLoading(true);
            setError(null);
            try {
                if (isVendor && !isSuper) {
                    const me = await apiFetch<{ shop: Shop | null }>(
                        "/api/dashboard/shops/me",
                        { token },
                    );
                    if (cancelled) return;
                    if (!me.shop) {
                        navigate("/stores/new", { replace: true });
                        return;
                    }
                }

                const params = new URLSearchParams({ limit: "50" });
                if (q.trim()) params.set("q", q.trim());
                const data = await apiFetch<{
                    shops: Shop[];
                    pagination: { total: number };
                }>(`/api/dashboard/shops?${params.toString()}`, { token });
                if (cancelled) return;
                setStores(data.shops);
                setTotal(data.pagination.total);
            } catch (err) {
                if (cancelled) return;
                setError(
                    err instanceof ApiError
                        ? err.message
                        : "Failed to load stores",
                );
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        void load();
        return () => {
            cancelled = true;
        };
    }, [token, q, isVendor, isSuper, navigate]);

    const activeCount = stores.filter((s) => s.status === "active").length;
    const myUserId = user?.id;
    const myStores = isSuper
        ? stores.filter((s) => s.user_id === myUserId)
        : [];
    const partnerStores = isSuper
        ? stores.filter((s) => s.user_id !== myUserId)
        : stores;

    function renderStoreCard(store: Shop, mine: boolean) {
        return (
            <StoreCard
                key={store.id}
                store={store}
                mine={mine}
                view={view}
                canEdit={canEditStore}
                showOwner={seesAll}
                onMessage={
                    canMessageOwner && !mine
                        ? (target) =>
                              setMessageTarget({
                                  id: target.user_id,
                                  name: target.user
                                      ? `${target.user.first_name} ${target.user.last_name}`.trim()
                                      : target.shop_name,
                                  hint: `Owner of ${target.shop_name}`,
                              })
                        : undefined
                }
            />
        );
    }

    const listClass =
        view === "list"
            ? "divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-card"
            : "grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                title="Stores"
                description={
                    isSuper
                        ? "Your house store stays marked as Mine. Create other stores for a chosen owner."
                        : isAdmin
                          ? "Partner storefronts. As admin you can customize any store's public page."
                          : isModerator
                            ? "Assign helper vendors to store teams. Fee plans stay with super admin."
                            : "Your store profile and public store page on the Niyenin marketplace."
                }
                actions={
                    canManage ? (
                        <Button asChild>
                            <Link to="/stores/new">
                                <Plus className="size-4" />
                                {isSuper
                                    ? "Create store for owner"
                                    : "Create store"}
                            </Link>
                        </Button>
                    ) : null
                }
            />

            {/* Stats */}
            <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card px-4 py-4 shadow-sm">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-brand-tint text-brand-deep">
                        <Store className="size-4" />
                    </span>
                    <div>
                        <p className="text-xs text-muted-foreground">
                            Total stores
                        </p>
                        <p className="text-xl font-semibold tabular-nums">
                            {loading ? "…" : total}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card px-4 py-4 shadow-sm">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-brand-tint text-brand-deep">
                        <ArrowUpRight className="size-4" />
                    </span>
                    <div>
                        <p className="text-xs text-muted-foreground">
                            Active (page)
                        </p>
                        <p className="text-xl font-semibold tabular-nums">
                            {loading ? "…" : activeCount}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card px-4 py-4 shadow-sm">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-brand-tint text-brand-deep">
                        <Users className="size-4" />
                    </span>
                    <div>
                        <p className="text-xs text-muted-foreground">
                            {isSuper ? "My stores" : "Showing"}
                        </p>
                        <p className="text-xl font-semibold tabular-nums">
                            {loading
                                ? "…"
                                : isSuper
                                  ? myStores.length
                                  : stores.length}
                        </p>
                    </div>
                </div>
            </div>

            {/* Catalog */}
            <section className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
                <div className="flex flex-col gap-4 border-b border-border/70 bg-linear-to-r from-brand-tint/40 via-background to-background px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-primary text-white shadow-sm">
                            <Store className="size-3.5" />
                        </span>
                        <div>
                            <h2 className="text-sm font-semibold tracking-tight">
                                {isSuper ? "Store catalog" : "All stores"}
                            </h2>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                {isSuper
                                    ? "Mine first, then partner stores you created for other owners"
                                    : canManage
                                      ? "Edit the store profile, or customize its public page design"
                                      : isModerator
                                        ? "Open a store to manage its helper team"
                                        : "Customize a store's public page design (admin override)"}
                            </p>
                        </div>
                    </div>
                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
                    <div
                        role="group"
                        aria-label="Store layout"
                        className="inline-flex shrink-0 rounded-lg border border-border bg-muted/40 p-0.5"
                    >
                        {(
                            [
                                { id: "grid", label: "Grid", icon: LayoutGrid },
                                { id: "list", label: "List", icon: List },
                            ] as const
                        ).map(({ id, label, icon: Icon }) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={view === id}
                                onClick={() => changeView(id)}
                                className={cn(
                                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                                    view === id
                                        ? "bg-card text-foreground shadow-sm"
                                        : "text-muted-foreground hover:text-foreground",
                                )}
                            >
                                <Icon className="size-3.5" />
                                {label}
                            </button>
                        ))}
                    </div>
                    {seesAll ? (
                        <form
                            className="flex w-full gap-2 sm:max-w-sm"
                            onSubmit={(e) => {
                                e.preventDefault();
                                setQ(searchDraft.trim());
                            }}
                        >
                            <div className="relative min-w-0 flex-1">
                                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={searchDraft}
                                    onChange={(e) =>
                                        setSearchDraft(e.target.value)
                                    }
                                    placeholder="Search name or slug…"
                                    className="pl-9"
                                />
                            </div>
                            <Button type="submit" variant="secondary" size="sm">
                                Search
                            </Button>
                        </form>
                    ) : null}
                    </div>
                </div>

                <div className="p-5">
                    {error ? (
                        <p
                            className="mb-4 text-sm text-destructive"
                            role="alert"
                        >
                            {error}
                        </p>
                    ) : null}

                    {loading ? (
                        <p className="py-16 text-center text-sm text-muted-foreground">
                            Loading stores…
                        </p>
                    ) : stores.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-14 text-center">
                            <Store className="mx-auto size-8 text-muted-foreground/40" />
                            <p className="mt-3 text-sm font-medium">
                                No stores yet
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {isSuper
                                    ? "Create a house store for yourself, or create one for a partner owner."
                                    : canManage
                                      ? "Create a store to sell on the marketplace."
                                      : "Stores appear here once vendors create them."}
                            </p>
                            {canManage ? (
                                <Button asChild size="sm" className="mt-4">
                                    <Link to="/stores/new">
                                        <Plus className="size-3.5" />
                                        {isSuper
                                            ? "Create store for owner"
                                            : "Create store"}
                                    </Link>
                                </Button>
                            ) : null}
                        </div>
                    ) : (
                        <div className="space-y-8">
                            {isSuper && myStores.length > 0 ? (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-xs font-semibold uppercase tracking-wide text-brand-deep">
                                            My store
                                        </h3>
                                        <span className="h-px flex-1 bg-brand-primary/20" />
                                    </div>
                                    <ul className={listClass}>
                                        {myStores.map((store) =>
                                            renderStoreCard(store, true),
                                        )}
                                    </ul>
                                </div>
                            ) : null}

                            {partnerStores.length > 0 ? (
                                <div className="space-y-3">
                                    {isSuper ? (
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                                Partner stores
                                            </h3>
                                            <span className="h-px flex-1 bg-border" />
                                        </div>
                                    ) : null}
                                    <ul className={listClass}>
                                        {partnerStores.map((store) =>
                                            renderStoreCard(
                                                store,
                                                !isSuper &&
                                                    store.user_id === myUserId,
                                            ),
                                        )}
                                    </ul>
                                </div>
                            ) : isSuper && myStores.length > 0 ? (
                                <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
                                    No partner stores yet. Use{" "}
                                    <span className="font-medium text-foreground">
                                        Create store for owner
                                    </span>{" "}
                                    to assign a store to a vendor or staff
                                    member.
                                </p>
                            ) : null}
                        </div>
                    )}
                </div>
            </section>

            <DirectMessageDialog
                open={messageTarget !== null}
                onOpenChange={(open) => {
                    if (!open) setMessageTarget(null);
                }}
                target={messageTarget}
            />
        </div>
    );
}

/** @deprecated Use StoresPage */
export const ShopsPage = StoresPage;

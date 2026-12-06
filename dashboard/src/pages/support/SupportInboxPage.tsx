import { useCallback, useEffect, useState } from "react";
import { Inbox, MessagesSquare, RefreshCw, Search, UserX } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import {
  SUPPORT_CATEGORIES,
  SUPPORT_CATEGORY_LABEL,
  SUPPORT_PRIORITIES,
  SUPPORT_PRIORITY_META,
  SUPPORT_STATUS_META,
  SUPPORT_STATUSES,
  SUPPORT_TIER_LABEL,
  type StaffListResponse,
} from "@/lib/support";
import { findUnsafeInputReason } from "@/lib/validators/safeInput";
import { PageHeader, PagePanel, PageToolbar } from "@/components/dashboard/page-shell";
import { SupportPager, SupportTicketRows } from "@/components/support/SupportTicketList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

type Filters = {
  status: string;
  channel: string;
  category: string;
  priority: string;
  assigned: string;
  requester: string;
  tier: string;
};

const DEFAULT_FILTERS: Filters = {
  status: "active",
  channel: "all",
  category: "all",
  priority: "all",
  assigned: "all",
  requester: "all",
  tier: "all",
};

function FilterSelect({
  value,
  onChange,
  label,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" className="w-auto min-w-32" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Stat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string | number; hint?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-sm">
      <span className="flex size-9 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">{icon}</span>
      <div className="min-w-0">
        <p className="m-0 text-xs text-muted-foreground">{label}</p>
        <p className="m-0 text-lg font-semibold tabular-nums text-foreground">{value}</p>
        {hint ? <p className="m-0 text-[11px] text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

/**
 * Staff support inbox — moderators and admins see only their own tier (moderators take new requests,
 * admins only what a moderator escalates). The super admin sees every ticket of every tier, read-only
 * until he chooses to step in; only tier 3 (escalated by an admin) actually needs him.
 */
export default function SupportInboxPage() {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<StaffListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trimmed = search.trim();
      const reason = trimmed ? findUnsafeInputReason(trimmed) : null;
      setSearchError(reason);
      if (!reason) {
        setQuery(trimmed.slice(0, 100));
        setPage(1);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ status: filters.status, assigned: filters.assigned, page: String(page), limit: "20" });
    if (filters.channel !== "all") params.set("channel", filters.channel);
    if (filters.category !== "all") params.set("category", filters.category);
    if (filters.priority !== "all") params.set("priority", filters.priority);
    if (filters.requester !== "all") params.set("requester", filters.requester);
    if (filters.tier !== "all") params.set("tier", filters.tier);
    if (query) params.set("q", query);
    try {
      setData(await apiFetch<StaffListResponse>(`/api/dashboard/support?${params.toString()}`, { method: "GET" }));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the support inbox");
    } finally {
      setLoading(false);
    }
  }, [filters, page, query]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [load]);

  function setFilter<K extends keyof Filters>(key: K, value: string) {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  }

  const filtersActive = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS) || query !== "";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Support inbox"
        description={
          data?.all_tiers
            ? "Every live chat and ticket from customers and vendors, from all tiers. Moderators and admins handle them; you can read anything and step in to reply only when you choose."
            : "Live chats and tickets from customers and vendors. Reply, escalate to the next role if you need help, or resolve."
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading} className="gap-1.5">
            <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /> Refresh
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={<Inbox className="size-4" />}
          label="Needs attention"
          value={data?.summary.unread ?? "—"}
          hint={data?.all_tiers ? "Escalated to you (tier 3)" : "New messages to read"}
        />
        <Stat icon={<MessagesSquare className="size-4" />} label="Open live chats" value={data?.summary.open_live_chats ?? "—"} />
        <Stat icon={<UserX className="size-4" />} label="Unassigned" value={data?.summary.unassigned ?? "—"} />
        <Stat
          icon={<span className="text-xs font-bold">T{data?.tier ?? "?"}</span>}
          label="Your support tier"
          value={data ? (SUPPORT_TIER_LABEL[data.tier]?.split(" · ")[1] ?? `Tier ${data.tier}`) : "—"}
          hint={
            data
              ? data.all_tiers
                ? "You see every tier; reply only if you step in"
                : data.tier === 1
                ? "Takes every new request"
                : data.tier === 2
                  ? "Only tickets a moderator escalates"
                  : "Only tickets an admin escalates"
              : undefined
          }
        />
      </div>

      <PageToolbar>
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket #, subject, name, email, order…"
            aria-label="Search tickets"
            aria-invalid={searchError ? true : undefined}
            maxLength={100}
            className="h-8 pl-8"
          />
        </div>
        <FilterSelect
          label="Status"
          value={filters.status}
          onChange={(v) => setFilter("status", v)}
          options={[
            { value: "active", label: "Active" },
            { value: "all", label: "All statuses" },
            ...SUPPORT_STATUSES.map((s) => ({ value: s, label: SUPPORT_STATUS_META[s].label })),
          ]}
        />
        <FilterSelect
          label="Channel"
          value={filters.channel}
          onChange={(v) => setFilter("channel", v)}
          options={[
            { value: "all", label: "All channels" },
            { value: "live_chat", label: "Live chat" },
            { value: "ticket", label: "Tickets" },
          ]}
        />
        {data?.all_tiers ? (
          <FilterSelect
            label="Tier"
            value={filters.tier}
            onChange={(v) => setFilter("tier", v)}
            options={[
              { value: "all", label: "All tiers" },
              ...[1, 2, 3].map((t) => ({ value: String(t), label: SUPPORT_TIER_LABEL[t] ?? `Tier ${t}` })),
            ]}
          />
        ) : null}
        <FilterSelect
          label="From"
          value={filters.requester}
          onChange={(v) => setFilter("requester", v)}
          options={[
            { value: "all", label: "Everyone" },
            { value: "customer", label: "Customers" },
            { value: "vendor", label: "Vendors" },
          ]}
        />
        <FilterSelect
          label="Topic"
          value={filters.category}
          onChange={(v) => setFilter("category", v)}
          options={[
            { value: "all", label: "All topics" },
            ...SUPPORT_CATEGORIES.map((c) => ({ value: c, label: SUPPORT_CATEGORY_LABEL[c] })),
          ]}
        />
        <FilterSelect
          label="Priority"
          value={filters.priority}
          onChange={(v) => setFilter("priority", v)}
          options={[
            { value: "all", label: "Any priority" },
            ...SUPPORT_PRIORITIES.map((p) => ({ value: p, label: SUPPORT_PRIORITY_META[p].label })),
          ]}
        />
        <FilterSelect
          label="Assignee"
          value={filters.assigned}
          onChange={(v) => setFilter("assigned", v)}
          options={[
            { value: "all", label: "Anyone" },
            { value: "me", label: "Assigned to me" },
            { value: "unassigned", label: "Unassigned" },
          ]}
        />
        {filtersActive ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFilters(DEFAULT_FILTERS);
              setSearch("");
              setQuery("");
              setPage(1);
            }}
          >
            Reset
          </Button>
        ) : null}
      </PageToolbar>
      {searchError ? (
        <p className="-mt-3 text-xs text-destructive" role="alert">
          {searchError}
        </p>
      ) : null}

      <PagePanel>
        {loading && !data ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="p-6 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : data && data.tickets.length > 0 ? (
          <>
            <SupportTicketRows tickets={data.tickets} basePath="/support/inbox" staff />
            <SupportPager pagination={data.pagination} onPage={setPage} disabled={loading} />
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <Inbox className="size-8 text-muted-foreground" aria-hidden />
            <p className="m-0 text-sm font-medium text-foreground">Nothing in the queue</p>
            <p className="m-0 text-sm text-muted-foreground">
              {filtersActive ? "No conversations match these filters." : "New chats and tickets will show up here."}
            </p>
          </div>
        )}
      </PagePanel>
    </div>
  );
}

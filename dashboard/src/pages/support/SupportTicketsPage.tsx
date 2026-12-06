import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LifeBuoy, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiFetch } from "@/lib/api";
import {
  SUPPORT_STATUS_META,
  type RequesterListResponse,
  type SupportChannel,
  type SupportChannels,
  type SupportStatus,
} from "@/lib/support";
import { PageHeader, PagePanel, SegmentedControl, SegmentedControlItem } from "@/components/dashboard/page-shell";
import { NewSupportDialog } from "@/components/support/NewSupportDialog";
import { SupportChannelPicker } from "@/components/support/SupportChannelPicker";
import { SupportPager, SupportTicketRows } from "@/components/support/SupportTicketList";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type Tab = "active" | "all" | SupportStatus;
const TABS: { key: Tab; label: string }[] = [
  { key: "active", label: "Active" },
  { key: "resolved", label: SUPPORT_STATUS_META.resolved.label },
  { key: "closed", label: SUPPORT_STATUS_META.closed.label },
  { key: "all", label: "All" },
];

/** Vendor "Help & support": pick a channel, then follow your conversations. */
export default function SupportTicketsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("active");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RequesterListResponse | null>(null);
  const [channels, setChannels] = useState<SupportChannels | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogChannel, setDialogChannel] = useState<SupportChannel | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<RequesterListResponse>(
        `/api/support/tickets?status=${tab}&page=${page}&limit=20`,
        { method: "GET" },
      );
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load your support requests");
    } finally {
      setLoading(false);
    }
  }, [page, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    apiFetch<SupportChannels>("/api/support/channels", { method: "GET" })
      .then(setChannels)
      .catch(() => setChannels(null));
  }, []);

  // Light refresh so a new staff reply shows up without reloading.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Help & support"
        description="Choose how you want to reach the Niyenin support team. Live chat is fastest; tickets are best for disputes and payouts."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading} className="gap-1.5">
              <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /> Refresh
            </Button>
            <Button size="sm" onClick={() => setDialogChannel("ticket")} className="gap-1.5">
              <Plus className="size-4" /> New ticket
            </Button>
          </>
        }
      />

      <SupportChannelPicker channels={channels} onStart={setDialogChannel} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl aria-label="Filter conversations">
          {TABS.map((t) => (
            <SegmentedControlItem
              key={t.key}
              active={tab === t.key}
              onClick={() => {
                setTab(t.key);
                setPage(1);
              }}
            >
              {t.label}
              {data ? <span className="ml-1.5 text-xs opacity-70">{data.counts[t.key]}</span> : null}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>

      <PagePanel>
        {loading && !data ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="p-6 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : data && data.tickets.length > 0 ? (
          <>
            <SupportTicketRows tickets={data.tickets} basePath="/support/tickets" />
            <SupportPager pagination={data.pagination} onPage={setPage} disabled={loading} />
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <LifeBuoy className="size-8 text-muted-foreground" aria-hidden />
            <p className="m-0 text-sm font-medium text-foreground">No conversations here yet</p>
            <p className="m-0 max-w-sm text-sm text-muted-foreground">
              Start a live chat or raise a ticket above — your history will appear here.
            </p>
          </div>
        )}
      </PagePanel>

      <NewSupportDialog
        channel={dialogChannel}
        onOpenChange={(open) => !open && setDialogChannel(null)}
        onCreated={(ticket, existing) => {
          setDialogChannel(null);
          toast.success(existing ? "Message added to your open chat" : "Request sent to support");
          navigate(`/support/tickets/${ticket.id}`);
        }}
      />
    </div>
  );
}

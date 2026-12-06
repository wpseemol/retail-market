import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useSupportThread } from "@/hooks/use-support-thread";
import { ApiError, apiFetch } from "@/lib/api";
import { SUPPORT_CATEGORY_LABEL, type SupportTicket } from "@/lib/support";
import { PagePanel } from "@/components/dashboard/page-shell";
import { SupportChannelChip, SupportPriorityPill, SupportStatusPill } from "@/components/support/SupportBadges";
import { SupportComposer, SupportMessageList } from "@/components/support/SupportThread";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Vendor view of one conversation (own ticket or a store teammate's). */
export default function SupportTicketPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { ticket, messages, loading, error, append, setTicket, poll } = useSupportThread("/api/support/tickets", id);
  const [closing, setClosing] = useState(false);

  async function onClose(t: SupportTicket) {
    const ok = await confirm({
      title: `Close ${t.ticket_number}?`,
      description:
        "Support will see this conversation as finished and you won't be able to reply. You can always start a new request.",
      confirmLabel: "Close conversation",
      tone: "warning",
    });
    if (!ok) return;
    setClosing(true);
    try {
      const data = await apiFetch<{ ticket: SupportTicket }>(`/api/support/tickets/${t.id}/close`, { method: "POST" });
      setTicket(data.ticket);
      void poll();
      toast.success("Conversation closed");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not close the conversation");
    } finally {
      setClosing(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-destructive" role="alert">
          {error?.message ?? "Conversation not found"}
        </p>
        <Button variant="outline" size="sm" onClick={() => navigate("/support/tickets")}>
          Back to support
        </Button>
      </div>
    );
  }

  const closed = ticket.status === "closed";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        to="/support/tickets"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Help & support
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="min-w-0">
          <h1 className="m-0 text-xl font-semibold tracking-tight text-foreground">{ticket.subject}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
            <span className="font-mono">{ticket.ticket_number}</span>
            <SupportChannelChip channel={ticket.channel} />
            <span>{SUPPORT_CATEGORY_LABEL[ticket.category]}</span>
            {ticket.order ? <span>Order {ticket.order.order_number}</span> : null}
            {ticket.agent_name ? <span>Agent: {ticket.agent_name}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ticket.priority !== "normal" ? <SupportPriorityPill priority={ticket.priority} /> : null}
          <SupportStatusPill status={ticket.status} />
          {!closed ? (
            <Button variant="outline" size="sm" disabled={closing} onClick={() => void onClose(ticket)} className="gap-1.5">
              {closing ? <Loader2 className="size-4 animate-spin" /> : <XCircle className="size-4" />}
              Close
            </Button>
          ) : null}
        </div>
      </div>

      <PagePanel className="p-4">
        <div className="max-h-[55vh] min-h-48 overflow-y-auto pr-1">
          <SupportMessageList messages={messages} perspective="requester" />
        </div>
      </PagePanel>

      <SupportComposer
        postPath={`/api/support/tickets/${ticket.id}/messages`}
        disabled={closed}
        disabledReason="This conversation is closed. Start a new request if you still need help."
        onSent={(m) => {
          append(m);
          if (ticket.status === "resolved" || ticket.status === "waiting_requester") void poll();
        }}
      />
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowUpRight, Eye, Loader2, Reply, UserCheck, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useSupportThread } from "@/hooks/use-support-thread";
import { ApiError, apiFetch } from "@/lib/api";
import {
  SUPPORT_CATEGORY_LABEL,
  SUPPORT_PRIORITIES,
  SUPPORT_PRIORITY_META,
  SUPPORT_STATUS_META,
  SUPPORT_STATUSES,
  SUPPORT_TIER_LABEL,
  type SupportDetailResponse,
  type SupportPriority,
  type SupportStatus,
  type SupportTicket,
} from "@/lib/support";
import { supportEscalateFormSchema, type SupportEscalateFormValues } from "@/lib/validators/support";
import { useAuthStore } from "@/store/auth";
import { PagePanel } from "@/components/dashboard/page-shell";
import {
  SupportChannelChip,
  SupportPriorityPill,
  SupportStatusPill,
  SupportTierChip,
} from "@/components/support/SupportBadges";
import { SupportComposer, SupportMessageList } from "@/components/support/SupportThread";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

function EscalateDialog({
  open,
  nextTier,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  nextTier: number | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const form = useForm<SupportEscalateFormValues>({
    resolver: zodResolver(supportEscalateFormSchema),
    defaultValues: { reason: "" },
  });
  const submitting = form.formState.isSubmitting;

  async function handle(values: SupportEscalateFormValues) {
    try {
      await onSubmit(values.reason);
      form.reset({ reason: "" });
      onOpenChange(false);
    } catch (err) {
      form.setError("root", { message: err instanceof ApiError ? err.message : "Could not escalate" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Escalate to {nextTier ? SUPPORT_TIER_LABEL[nextTier] : "next tier"}</DialogTitle>
          <DialogDescription>
            The ticket moves to {nextTier === 3 ? "the super admin" : "an admin"} and leaves your queue — only you can
            bring them in, and you will not be able to reply afterwards. Your reason is an internal note; the requester
            only sees that it was escalated.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handle)} className="flex flex-col gap-4" noValidate>
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason</FormLabel>
                  <FormControl>
                    <Textarea {...field} rows={4} maxLength={1000} className="resize-none" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {form.formState.errors.root?.message ? (
              <p role="alert" className="text-sm text-destructive">
                {form.formState.errors.root.message}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="gap-1.5">
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <ArrowUpRight className="size-4" />}
                Escalate
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function SideRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="m-0 text-sm text-foreground">{children}</dd>
    </div>
  );
}

/** Staff view of one conversation: thread, internal notes, status, assignment, escalation. */
export default function SupportInboxTicketPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const me = useAuthStore((state) => state.user);
  const { ticket, messages, permissions, loading, error, append, setTicket, setPermissions, reload } = useSupportThread(
    "/api/dashboard/support",
    id,
  );
  const [busy, setBusy] = useState(false);
  const [escalateOpen, setEscalateOpen] = useState(false);
  // The super admin only watches a lower tier's ticket until he chooses to step in.
  const [steppedIn, setSteppedIn] = useState(false);
  useEffect(() => {
    setSteppedIn(false);
  }, [id]);

  function apply(data: SupportDetailResponse | { ticket: SupportTicket; permissions?: SupportDetailResponse["permissions"] }) {
    setTicket(data.ticket);
    if (data.permissions) setPermissions(data.permissions);
  }

  async function patch(body: { status?: SupportStatus; priority?: SupportPriority; assign?: "me" | "none" }, success: string) {
    if (!ticket) return;
    setBusy(true);
    try {
      const data = await apiFetch<{ ticket: SupportTicket; permissions: SupportDetailResponse["permissions"] }>(
        `/api/dashboard/support/${ticket.id}`,
        { method: "PATCH", body },
      );
      apply(data);
      void reload();
      toast.success(success);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update the ticket");
      if (err instanceof ApiError && err.status === 409) void reload();
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(status: SupportStatus) {
    if (!ticket || status === ticket.status) return;
    if (status === "closed") {
      const ok = await confirm({
        title: `Close ${ticket.ticket_number}?`,
        description: "The requester can no longer reply. You can reopen the ticket later by changing its status.",
        confirmLabel: "Close ticket",
        tone: "warning",
      });
      if (!ok) return;
    }
    await patch({ status }, `Marked as ${SUPPORT_STATUS_META[status].label.toLowerCase()}`);
  }

  async function escalate(reason: string) {
    if (!ticket) return;
    const data = await apiFetch<{ ticket: SupportTicket; permissions: SupportDetailResponse["permissions"]; message: string }>(
      `/api/dashboard/support/${ticket.id}/escalate`,
      { method: "POST", body: { reason } },
    );
    apply(data);
    toast.success(data.message);
    // The ticket now sits in a higher tier's queue, so go back to your own.
    navigate("/support/inbox");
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
          {error?.status === 404 ? "This ticket doesn't exist or is outside your support tier." : (error?.message ?? "Ticket not found")}
        </p>
        <Button variant="outline" size="sm" onClick={() => navigate("/support/inbox")}>
          Back to inbox
        </Button>
      </div>
    );
  }

  const watching = Boolean(permissions?.stepping_in) && !steppedIn;
  const canAct = (permissions?.can_act ?? false) && !watching;
  const mine = ticket.assignee?.id === me?.id;

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/support/inbox"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Support inbox
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="min-w-0">
          <h1 className="m-0 text-xl font-semibold tracking-tight text-foreground">{ticket.subject}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
            <span className="font-mono">{ticket.ticket_number}</span>
            <SupportChannelChip channel={ticket.channel} />
            <span>{SUPPORT_CATEGORY_LABEL[ticket.category]}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ticket.tier ? <SupportTierChip tier={ticket.tier} /> : null}
          <SupportPriorityPill priority={ticket.priority} />
          <SupportStatusPill status={ticket.status} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <PagePanel className="p-4">
            <div className="max-h-[58vh] min-h-56 overflow-y-auto pr-1">
              <SupportMessageList messages={messages} perspective="staff" />
            </div>
          </PagePanel>
          {watching ? (
            <PagePanel className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="m-0 flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Eye className="size-4 text-amber-600" aria-hidden /> You are watching this conversation
                </p>
                <p className="m-0 mt-1 text-xs text-muted-foreground">
                  It is in {(ticket.tier ? SUPPORT_TIER_LABEL[ticket.tier] : undefined) ?? `tier ${ticket.tier}`}, handled by that team. Reading changes
                  nothing for them. Step in only if you want to reply or change it — they will see a note that you joined.
                </p>
              </div>
              <Button size="sm" onClick={() => setSteppedIn(true)} className="gap-1.5">
                <Reply className="size-4" /> Reply as super admin
              </Button>
            </PagePanel>
          ) : (
            <SupportComposer
              postPath={`/api/dashboard/support/${ticket.id}/messages`}
              allowInternal
              disabled={!canAct}
              disabledReason="This ticket is no longer in your support tier, so you cannot reply."
              onSent={(m) => {
                append(m);
                if (!m.internal) void reload();
              }}
            />
          )}
          {ticket.status === "closed" && canAct ? (
            <p className="text-xs text-muted-foreground">
              Closed — requesters can&apos;t reply. Internal notes are still allowed; reopen from the status menu to reply publicly.
            </p>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4">
          <PagePanel className="p-4">
            <dl className="m-0 flex flex-col gap-3">
              <SideRow label="Requester">
                <span className="font-medium">{ticket.requester?.name}</span>
                <span className="ml-1.5 text-xs capitalize text-muted-foreground">({ticket.requester_role})</span>
                <br />
                <a href={`mailto:${ticket.requester?.email}`} className="break-all text-xs text-muted-foreground hover:underline">
                  {ticket.requester?.email}
                </a>
                {ticket.requester?.phone ? <div className="text-xs text-muted-foreground">{ticket.requester.phone}</div> : null}
              </SideRow>
              {ticket.vendor ? <SideRow label="Store">{ticket.vendor.shop_name}</SideRow> : null}
              {ticket.order ? (
                <SideRow label="Order">
                  <Link to={`/orders/${ticket.order.id}`} className="font-mono text-brand-primary hover:underline">
                    {ticket.order.order_number}
                  </Link>
                </SideRow>
              ) : null}
              <SideRow label="Assigned to">{ticket.assignee ? ticket.assignee.name : <span className="text-muted-foreground">Nobody yet</span>}</SideRow>
            </dl>
          </PagePanel>

          <PagePanel className="flex flex-col gap-3 p-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">Status</span>
              <Select value={ticket.status} onValueChange={(v) => void changeStatus(v as SupportStatus)} disabled={busy || !canAct}>
                <SelectTrigger className="w-full" aria-label="Ticket status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SUPPORT_STATUS_META[s].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">Priority</span>
              <Select
                value={ticket.priority}
                onValueChange={(v) => void patch({ priority: v as SupportPriority }, "Priority updated")}
                disabled={busy || !canAct}
              >
                <SelectTrigger className="w-full" aria-label="Ticket priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORT_PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {SUPPORT_PRIORITY_META[p].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={busy || !canAct}
              onClick={() => void patch({ assign: mine ? "none" : "me" }, mine ? "Unassigned" : "Assigned to you")}
              className="gap-1.5"
            >
              {mine ? <UserMinus className="size-4" /> : <UserCheck className="size-4" />}
              {mine ? "Unassign me" : "Assign to me"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy || !permissions?.can_escalate}
              title={
                permissions?.can_escalate
                  ? undefined
                  : ticket.status === "closed"
                    ? "Reopen the ticket first"
                    : "Super admin is the final tier"
              }
              onClick={() => setEscalateOpen(true)}
              className="gap-1.5"
            >
              <ArrowUpRight className="size-4" />
              {permissions?.next_tier === 2
                ? "Escalate to admin"
                : permissions?.next_tier === 3
                  ? "Escalate to super admin"
                  : "Escalate"}
            </Button>
          </PagePanel>
        </aside>
      </div>

      <EscalateDialog
        open={escalateOpen}
        nextTier={permissions?.next_tier ?? null}
        onOpenChange={setEscalateOpen}
        onSubmit={escalate}
      />
    </div>
  );
}

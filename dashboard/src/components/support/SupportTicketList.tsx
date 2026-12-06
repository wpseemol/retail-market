import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatSupportTime, type SupportPagination, type SupportTicket } from "@/lib/support";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  SupportCategoryText,
  SupportChannelChip,
  SupportPriorityPill,
  SupportStatusPill,
  SupportTierChip,
} from "./SupportBadges";

export function SupportTicketRows({
  tickets,
  basePath,
  staff = false,
}: {
  tickets: SupportTicket[];
  basePath: string;
  staff?: boolean;
}) {
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-border/70 p-0">
      {tickets.map((t) => (
        <li key={t.id}>
          <Link
            to={`${basePath}/${t.id}`}
            className="flex flex-col gap-1.5 px-4 py-3.5 transition-colors hover:bg-muted/40"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {t.unread ? <span className="size-2 shrink-0 rounded-full bg-brand-primary" aria-label="Unread" /> : null}
                <span className={cn("truncate text-sm text-foreground", t.unread ? "font-semibold" : "font-medium")}>
                  {t.subject}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {staff && t.tier ? <SupportTierChip tier={t.tier} /> : null}
                {t.priority !== "normal" ? <SupportPriorityPill priority={t.priority} /> : null}
                <SupportStatusPill status={t.status} />
              </div>
            </div>
            {t.preview ? <p className="m-0 line-clamp-1 text-[13px] text-muted-foreground">{t.preview}</p> : null}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="font-mono">{t.ticket_number}</span>
              <SupportChannelChip channel={t.channel} />
              <SupportCategoryText category={t.category} />
              {staff && t.requester ? (
                <span>
                  {t.requester.name} · {t.requester_role}
                  {t.vendor ? ` · ${t.vendor.shop_name}` : ""}
                </span>
              ) : null}
              {staff && t.assignee ? <span>Assigned to {t.assignee.name}</span> : null}
              {!staff && t.agent_name ? <span>Agent: {t.agent_name}</span> : null}
              {t.order ? <span>Order {t.order.order_number}</span> : null}
              <span className="ml-auto">{formatSupportTime(t.last_message_at)}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SupportPager({
  pagination,
  onPage,
  disabled,
}: {
  pagination: SupportPagination;
  onPage: (page: number) => void;
  disabled?: boolean;
}) {
  if (pagination.total_pages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-border/70 px-4 py-3 text-sm">
      <Button
        variant="outline"
        size="sm"
        disabled={disabled || pagination.page <= 1}
        onClick={() => onPage(pagination.page - 1)}
        className="gap-1"
      >
        <ChevronLeft className="size-4" /> Previous
      </Button>
      <span className="text-muted-foreground">
        Page {pagination.page} of {pagination.total_pages}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={disabled || pagination.page >= pagination.total_pages}
        onClick={() => onPage(pagination.page + 1)}
        className="gap-1"
      >
        Next <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

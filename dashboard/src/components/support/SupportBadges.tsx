import { Headset, MessagesSquare, Ticket } from "lucide-react";
import {
  SUPPORT_CATEGORY_LABEL,
  SUPPORT_CHANNEL_LABEL,
  SUPPORT_PRIORITY_META,
  SUPPORT_STATUS_META,
  SUPPORT_TIER_LABEL,
  type SupportCategory,
  type SupportChannel,
  type SupportPriority,
  type SupportStatus,
} from "@/lib/support";
import { cn } from "@/lib/utils";

const pillBase = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium";

export function SupportStatusPill({ status }: { status: SupportStatus }) {
  const meta = SUPPORT_STATUS_META[status];
  return (
    <span className={cn(pillBase, meta.pill)}>
      <span className={cn("size-1.5 rounded-full", meta.dot)} aria-hidden />
      {meta.label}
    </span>
  );
}

export function SupportPriorityPill({ priority }: { priority: SupportPriority }) {
  const meta = SUPPORT_PRIORITY_META[priority];
  return <span className={cn(pillBase, meta.pill)}>{meta.label}</span>;
}

export function SupportChannelChip({ channel }: { channel: SupportChannel }) {
  const Icon = channel === "live_chat" ? MessagesSquare : Ticket;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Icon className="size-3.5" aria-hidden />
      {SUPPORT_CHANNEL_LABEL[channel]}
    </span>
  );
}

export function SupportTierChip({ tier }: { tier: number }) {
  return (
    <span className={cn(pillBase, "border-border bg-muted/60 text-foreground")}>
      <Headset className="size-3" aria-hidden />
      {SUPPORT_TIER_LABEL[tier] ?? `Tier ${tier}`}
    </span>
  );
}

export function SupportCategoryText({ category }: { category: SupportCategory }) {
  return <span className="text-xs text-muted-foreground">{SUPPORT_CATEGORY_LABEL[category]}</span>;
}

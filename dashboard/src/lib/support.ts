import type { StaffRole } from "@/lib/api";

export const SUPPORT_CHANNELS = ["live_chat", "ticket"] as const;
export type SupportChannel = (typeof SUPPORT_CHANNELS)[number];

export const SUPPORT_STATUSES = ["open", "in_progress", "waiting_requester", "resolved", "closed"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const SUPPORT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

export const SUPPORT_CATEGORIES = [
  "order_issue",
  "dispute",
  "refund",
  "payment",
  "shipping",
  "product",
  "account",
  "technical",
  "payout",
  "store",
  "other",
] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

/** Topics a vendor may pick (mirror of `SUPPORT_CATEGORIES_BY_ROLE.vendor` in the API). */
export const VENDOR_SUPPORT_CATEGORIES: readonly SupportCategory[] = [
  "order_issue",
  "dispute",
  "payout",
  "product",
  "store",
  "account",
  "technical",
  "other",
];

export const SUPPORT_MESSAGE_MAX = 4000;

export const SUPPORT_CATEGORY_LABEL: Record<SupportCategory, string> = {
  order_issue: "Order issue",
  dispute: "Dispute",
  refund: "Refund",
  payment: "Payment",
  shipping: "Shipping",
  product: "Product listing",
  account: "Account",
  technical: "Technical problem",
  payout: "Payout & commission",
  store: "Store settings",
  other: "Something else",
};

export const SUPPORT_CHANNEL_LABEL: Record<SupportChannel, string> = {
  live_chat: "Live chat",
  ticket: "Support ticket",
};

export const SUPPORT_STATUS_META: Record<SupportStatus, { label: string; pill: string; dot: string }> = {
  open: {
    label: "Open",
    pill: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300",
    dot: "bg-sky-500",
  },
  in_progress: {
    label: "In progress",
    pill: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
    dot: "bg-amber-500",
  },
  waiting_requester: {
    label: "Waiting for requester",
    pill: "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300",
    dot: "bg-violet-500",
  },
  resolved: {
    label: "Resolved",
    pill: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
    dot: "bg-emerald-500",
  },
  closed: {
    label: "Closed",
    pill: "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-300",
    dot: "bg-slate-500",
  },
};

export const SUPPORT_PRIORITY_META: Record<SupportPriority, { label: string; pill: string }> = {
  low: {
    label: "Low",
    pill: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-300",
  },
  normal: {
    label: "Normal",
    pill: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300",
  },
  high: {
    label: "High",
    pill: "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300",
  },
  urgent: {
    label: "Urgent",
    pill: "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300",
  },
};

export const SUPPORT_TIER_LABEL: Record<number, string> = {
  1: "Tier 1 · Moderator",
  2: "Tier 2 · Admin",
  3: "Tier 3 · Super admin",
};

export type SupportTicket = {
  id: string;
  ticket_number: string;
  channel: SupportChannel;
  category: SupportCategory;
  priority: SupportPriority;
  status: SupportStatus;
  subject: string;
  requester_role: "customer" | "vendor";
  order: { id: string; order_number: string } | null;
  vendor: { id: string; shop_name: string; slug: string } | null;
  agent_name: string | null;
  unread: boolean;
  preview: string | null;
  last_message_at: string;
  resolved_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  /** Staff responses only. */
  tier?: number;
  requester?: { id: string; name: string; email: string; phone: string | null; role: string };
  assignee?: { id: string; name: string; role: StaffRole } | null;
};

export type SupportMessage = {
  id: string;
  kind: "message" | "system";
  from: "requester" | "support" | "system";
  body: string;
  author_name: string;
  created_at: string;
  /** Staff responses only. */
  internal?: boolean;
  author_role?: string;
};

export type SupportCounts = Record<"all" | "active" | SupportStatus, number>;

export type SupportPagination = { page: number; limit: number; total: number; total_pages: number };

export type RequesterListResponse = {
  tickets: SupportTicket[];
  counts: SupportCounts;
  unread_count: number;
  pagination: SupportPagination;
};

export type StaffListResponse = {
  tickets: SupportTicket[];
  counts: SupportCounts;
  summary: { unread: number; open_live_chats: number; unassigned: number };
  tier: number;
  /** Super admin: the list covers every tier; only tickets in his own tier need him. */
  all_tiers?: boolean;
  pagination: SupportPagination;
};

export type SupportPermissions = {
  can_act: boolean;
  can_reply: boolean;
  can_escalate: boolean;
  next_tier: number | null;
  /** The ticket sits in the viewer's own tier. */
  own_tier?: boolean;
  /** Super admin on a lower tier's ticket: he may act, but only after choosing to step in. */
  stepping_in?: boolean;
};

export type SupportDetailResponse = {
  ticket: SupportTicket;
  messages: SupportMessage[];
  permissions?: SupportPermissions;
};

export type SupportChannels = {
  channels: {
    live_chat: { enabled: boolean };
    ticket: { enabled: boolean };
    email: { enabled: boolean; address: string | null };
    phone: { enabled: boolean; number: string | null };
    whatsapp: { enabled: boolean; number: string | null; url: string | null };
  };
  hours_text: string | null;
  response_time_text: string | null;
};

export type SupportSettingsForm = {
  live_chat_enabled: boolean;
  ticket_enabled: boolean;
  email_enabled: boolean;
  support_email: string | null;
  phone_enabled: boolean;
  support_phone: string | null;
  whatsapp_enabled: boolean;
  whatsapp_number: string | null;
  hours_text: string | null;
  response_time_text: string | null;
};

export type SupportSettingsResponse = {
  settings: SupportChannels & { form: SupportSettingsForm; updated_at: string };
};

export function formatSupportTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function isTicketOpen(status: SupportStatus) {
  return status !== "closed";
}

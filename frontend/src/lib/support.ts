export const SUPPORT_CHANNELS = ["live_chat", "ticket"] as const;
export type SupportChannel = (typeof SUPPORT_CHANNELS)[number];

export const SUPPORT_STATUSES = ["open", "in_progress", "waiting_requester", "resolved", "closed"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const SUPPORT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

/** Topics a shopper may pick (mirror of `SUPPORT_CATEGORIES_BY_ROLE.customer` in the API). */
export const CUSTOMER_SUPPORT_CATEGORIES = [
  "order_issue",
  "dispute",
  "refund",
  "payment",
  "shipping",
  "product",
  "account",
  "technical",
  "other",
] as const;
export type SupportCategory = (typeof CUSTOMER_SUPPORT_CATEGORIES)[number];

export const SUPPORT_MESSAGE_MAX = 4000;
export const SUPPORT_SUBJECT_MAX = 150;

export type SupportTicket = {
  id: string;
  ticket_number: string;
  channel: SupportChannel;
  category: SupportCategory | "payout" | "store";
  priority: SupportPriority;
  status: SupportStatus;
  subject: string;
  order: { id: string; order_number: string } | null;
  agent_name: string | null;
  unread: boolean;
  preview: string | null;
  last_message_at: string;
  created_at: string;
};

export type SupportMessage = {
  id: string;
  kind: "message" | "system";
  from: "requester" | "support" | "system";
  body: string;
  author_name: string;
  created_at: string;
};

export type SupportCounts = Record<"all" | "active" | SupportStatus, number>;

export type SupportListResponse = {
  tickets: SupportTicket[];
  counts: SupportCounts;
  unread_count: number;
  pagination: { page: number; limit: number; total: number; total_pages: number };
};

export type SupportDetailResponse = {
  ticket: SupportTicket;
  messages: SupportMessage[];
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

export function formatSupportTime(iso: string, locale: string) {
  return new Date(iso).toLocaleString(locale === "bn" ? "bn-BD" : undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

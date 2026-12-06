import crypto from "node:crypto";
import type { Prisma, SupportSettings, UserRole } from "@prisma/client";
import { prisma } from "./prisma.js";
import { actorStoreIds } from "./vendorAccess.js";
import { findStaffUserIds, notifyUsers } from "./notifications.js";

/**
 * Staff tiers: 1 moderator (first line), 2 admin (escalation), 3 super_admin (final appeal).
 * Moderators and admins work **only their own tier**: a requester starts with a moderator; an admin only
 * sees a ticket after a moderator escalates it. The super admin can *see* every ticket of every tier
 * (reading changes nothing) and replies to a lower tier's ticket only when he chooses to step in.
 */
export const SUPPORT_MAX_TIER = 3;
const TIER_BY_ROLE: Partial<Record<UserRole, number>> = {
  moderator: 1,
  admin: 2,
  super_admin: 3,
};
const ROLES_BY_TIER: Record<number, Array<"moderator" | "admin" | "super_admin">> = {
  1: ["moderator"],
  2: ["admin"],
  3: ["super_admin"],
};

export const SUPPORT_STAFF_ROLES: UserRole[] = ["super_admin", "admin", "moderator"];
export const SUPPORT_REQUESTER_ROLES: UserRole[] = ["customer", "vendor"];

/** Max open (not resolved / closed) tickets one account may have at a time. */
export const SUPPORT_OPEN_TICKET_LIMIT = 10;
/** Hard cap on messages per conversation (stops runaway threads). */
export const SUPPORT_MESSAGES_PER_TICKET = 500;

export function staffTier(role: UserRole): number {
  return TIER_BY_ROLE[role] ?? 0;
}

/** Tickets a staff role can see in the inbox (the super admin sees every tier). */
export function staffTicketScope(role: UserRole): Prisma.SupportTicketWhereInput {
  return role === "super_admin" ? {} : { tier: staffTier(role) };
}

/** Tickets that are the role's own work (unread badge, "needs attention"): only its own tier. */
export function staffOwnTierScope(role: UserRole): Prisma.SupportTicketWhereInput {
  return { tier: staffTier(role) };
}

/**
 * Moderators / admins may reply to or change a ticket only while it sits in their own tier. The super
 * admin may act on any tier (the UI makes him choose to step in on a lower tier's ticket).
 */
export function staffCanActOn(role: UserRole, ticketTier: number): boolean {
  return role === "super_admin" || ticketTier === staffTier(role);
}

export const OPEN_STATUSES = ["open", "in_progress", "waiting_requester"] as const;
export const ACTIVE_STATUSES = [...OPEN_STATUSES, "resolved"] as const;

export function randomTicketNumber(): string {
  const d = new Date();
  const yy = String(d.getUTCFullYear()).slice(2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  return `SUP-${yy}${mm}${dd}-${suffix}`;
}

/** Create a ticket + first message; retries on the rare ticket-number collision. */
export async function createTicketWithMessage(input: {
  data: Omit<Prisma.SupportTicketUncheckedCreateInput, "ticket_number">;
  authorId: bigint;
  authorRole: UserRole;
  body: string;
}) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.supportTicket.create({
        data: {
          ...input.data,
          ticket_number: randomTicketNumber(),
          messages: {
            create: {
              author_id: input.authorId,
              author_role: input.authorRole,
              body: input.body,
            },
          },
        },
        include: ticketInclude,
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "P2002" && attempt < 4) continue;
      throw error;
    }
  }
  throw new Error("Could not allocate a ticket number");
}

export const ticketInclude = {
  requester: {
    select: { id: true, first_name: true, last_name: true, email: true, phone: true, role: true },
  },
  assignee: { select: { id: true, first_name: true, last_name: true, role: true } },
  vendor: { select: { id: true, shop_name: true, slug: true } },
  order: { select: { id: true, order_number: true } },
} satisfies Prisma.SupportTicketInclude;

export type TicketRow = Prisma.SupportTicketGetPayload<{ include: typeof ticketInclude }>;

export const messageInclude = {
  author: { select: { id: true, first_name: true, last_name: true, role: true } },
} satisfies Prisma.SupportMessageInclude;

export type MessageRow = Prisma.SupportMessageGetPayload<{ include: typeof messageInclude }>;

function fullName(u: { first_name: string; last_name: string } | null | undefined) {
  return u ? `${u.first_name} ${u.last_name}`.trim() : "";
}

type PublicOptions = { staff: boolean; preview?: string | null; messageCount?: number };

export function toPublicTicket(row: TicketRow, opts: PublicOptions) {
  const base = {
    id: row.id.toString(),
    ticket_number: row.ticket_number,
    channel: row.channel,
    category: row.category,
    priority: row.priority,
    status: row.status,
    subject: row.subject,
    requester_role: row.requester_role,
    order: row.order ? { id: row.order.id.toString(), order_number: row.order.order_number } : null,
    vendor: row.vendor
      ? { id: row.vendor.id.toString(), shop_name: row.vendor.shop_name, slug: row.vendor.slug }
      : null,
    /** Requesters only learn the agent's first name, never the staff role. */
    agent_name: row.assignee?.first_name ?? null,
    unread: opts.staff ? row.staff_unread : row.requester_unread,
    preview: opts.preview ?? null,
    message_count: opts.messageCount ?? null,
    last_message_at: row.last_message_at.toISOString(),
    resolved_at: row.resolved_at?.toISOString() ?? null,
    closed_at: row.closed_at?.toISOString() ?? null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
  if (!opts.staff) return base;
  return {
    ...base,
    tier: row.tier,
    requester: {
      id: row.requester.id.toString(),
      name: fullName(row.requester),
      email: row.requester.email,
      phone: row.requester.phone,
      role: row.requester.role,
    },
    assignee: row.assignee
      ? { id: row.assignee.id.toString(), name: fullName(row.assignee), role: row.assignee.role }
      : null,
  };
}

export function toPublicMessage(row: MessageRow, opts: { staff: boolean }) {
  // Store teammates share a vendor ticket, so "requester" means any customer / vendor author.
  const fromRequester = row.author_role === "customer" || row.author_role === "vendor";
  const isSystem = row.kind === "system";
  const from: "requester" | "support" | "system" = isSystem
    ? "system"
    : fromRequester
      ? "requester"
      : "support";

  const base = {
    id: row.id.toString(),
    kind: row.kind,
    from,
    body: row.body,
    created_at: row.created_at.toISOString(),
  };

  if (!opts.staff) {
    return {
      ...base,
      author_name: from === "support" ? (row.author?.first_name ?? "Support") : fullName(row.author),
    };
  }
  return {
    ...base,
    internal: row.is_internal,
    author_name: fullName(row.author) || "System",
    author_role: row.author_role,
  };
}

export async function ensureSupportSettings(): Promise<SupportSettings> {
  return prisma.supportSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

function digits(value: string) {
  return value.replace(/[^\d]/g, "");
}

export function toPublicSupportSettings(row: SupportSettings, staff = false) {
  const email = row.email_enabled ? row.support_email : null;
  const phone = row.phone_enabled ? row.support_phone : null;
  const whatsapp = row.whatsapp_enabled ? row.whatsapp_number : null;
  const channels = {
    live_chat: { enabled: row.live_chat_enabled },
    ticket: { enabled: row.ticket_enabled },
    email: { enabled: Boolean(email), address: email },
    phone: { enabled: Boolean(phone), number: phone },
    whatsapp: {
      enabled: Boolean(whatsapp),
      number: whatsapp,
      url: whatsapp ? `https://wa.me/${digits(whatsapp)}` : null,
    },
  };
  const shared = {
    channels,
    hours_text: row.hours_text,
    response_time_text: row.response_time_text,
  };
  if (!staff) return shared;
  return {
    ...shared,
    form: {
      live_chat_enabled: row.live_chat_enabled,
      ticket_enabled: row.ticket_enabled,
      email_enabled: row.email_enabled,
      support_email: row.support_email,
      phone_enabled: row.phone_enabled,
      support_phone: row.support_phone,
      whatsapp_enabled: row.whatsapp_enabled,
      whatsapp_number: row.whatsapp_number,
      hours_text: row.hours_text,
      response_time_text: row.response_time_text,
    },
    updated_at: row.updated_at.toISOString(),
  };
}

/** Where a requester can open a ticket: shopper → storefront, vendor → dashboard. */
export function requesterTicketLink(ticketId: bigint) {
  return `/support/tickets/${ticketId.toString()}`;
}
export function staffTicketLink(ticketId: bigint) {
  return `/support/inbox/${ticketId.toString()}`;
}

/** Tickets a customer / vendor may open: their own, plus store tickets for vendor team members. */
export async function requesterTicketScope(
  userId: bigint,
  role: UserRole,
): Promise<Prisma.SupportTicketWhereInput> {
  if (role !== "vendor") return { requester_id: userId };
  const storeIds = (await actorStoreIds(userId, role)) ?? [];
  return storeIds.length > 0
    ? { OR: [{ requester_id: userId }, { vendor_id: { in: storeIds } }] }
    : { requester_id: userId };
}

/** Tell the staff who work a given tier that a ticket needs them. */
export async function notifyTierStaff(
  tier: number,
  ticket: { id: bigint; ticket_number: string; subject: string; channel: string },
  payload: { type: string; title: string; body: string },
) {
  const roles = ROLES_BY_TIER[tier] ?? ROLES_BY_TIER[1];
  const ids = await findStaffUserIds(roles);
  await notifyUsers(ids, {
    type: payload.type,
    title: payload.title,
    body: payload.body,
    data: { ticket_id: ticket.id.toString(), ticket_number: ticket.ticket_number, channel: ticket.channel },
    link: staffTicketLink(ticket.id),
  });
}

export function previewOf(body: string, max = 120) {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

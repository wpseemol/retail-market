import { Router, type Request, type Response } from "express";
import type { Prisma, SupportTicketStatus, UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { rateLimit } from "../lib/rateLimit.js";
import { notifyUser } from "../lib/notifications.js";
import {
  ACTIVE_STATUSES,
  ensureSupportSettings,
  messageInclude,
  notifyTierStaff,
  previewOf,
  requesterTicketLink,
  staffCanActOn,
  staffOwnTierScope,
  staffTicketScope,
  staffTier,
  SUPPORT_MAX_TIER,
  SUPPORT_MESSAGES_PER_TICKET,
  SUPPORT_STAFF_ROLES,
  ticketInclude,
  toPublicMessage,
  toPublicSupportSettings,
  toPublicTicket,
  type TicketRow,
} from "../lib/support.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { parseBigIntId } from "../utils/ids.js";
import {
  escalateSchema,
  staffListQuerySchema,
  staffReplySchema,
  staffUpdateSchema,
  ticketDetailQuerySchema,
  updateSupportSettingsSchema,
} from "../validators/support.js";

/**
 * Staff support inbox, tiered like the RBAC matrix:
 * moderator = tier 1, admin = tier 2, super_admin = tier 3 (final appeal).
 * Each role sees only its own tier: moderators take every new request, admins only get what a
 * moderator escalates, and the super admin only gets what an admin escalates.
 * Vendors raise their own tickets through `/api/support` instead.
 */
export const dashboardSupportRouter = Router();

dashboardSupportRouter.use(requireAuth, requireRoles(...SUPPORT_STAFF_ROLES));

const replyLimiter = rateLimit({
  name: "SUPPORT_STAFF_REPLY",
  max: 120,
  windowMs: 10 * 60 * 1000,
  message: "You are sending replies too quickly. Please slow down.",
  key: (req) => req.auth?.userId.toString() ?? "anon",
});

function validationError(
  res: Response,
  error: { flatten: () => { fieldErrors: unknown } },
  message = "Validation failed",
) {
  return res.status(400).json({ message, errors: error.flatten().fieldErrors });
}

/** What the signed-in role may do with this ticket (the UI reads this instead of guessing). */
function ticketPermissions(role: UserRole, ticket: { tier: number; status: SupportTicketStatus }) {
  const canAct = staffCanActOn(role, ticket.tier);
  const ownTier = staffTier(role) === ticket.tier;
  const nextTier = ticket.tier + 1;
  return {
    can_act: canAct,
    can_reply: canAct && ticket.status !== "closed",
    // Only the tier that holds the ticket escalates it (the super admin has nobody above).
    can_escalate: ownTier && ticket.status !== "closed" && nextTier <= SUPPORT_MAX_TIER,
    next_tier: nextTier <= SUPPORT_MAX_TIER ? nextTier : null,
    /** The ticket sits in the viewer's own tier. */
    own_tier: ownTier,
    /** The super admin looking at a lower tier's ticket: allowed to act, but only if he chooses to step in. */
    stepping_in: canAct && !ownTier,
  };
}

const requireSettingsRole = requireRoles("super_admin", "admin");

dashboardSupportRouter.get(
  "/settings",
  requireSettingsRole,
  asyncHandler(async (_req, res) => {
    const settings = await ensureSupportSettings();
    return res.json({ settings: toPublicSupportSettings(settings, true) });
  }),
);

dashboardSupportRouter.patch(
  "/settings",
  requireSettingsRole,
  asyncHandler(async (req, res) => {
    const parsed = updateSupportSettingsSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);
    const input = parsed.data;
    const current = await ensureSupportSettings();

    const next = {
      email_enabled: input.email_enabled ?? current.email_enabled,
      support_email: input.support_email === undefined ? current.support_email : input.support_email,
      phone_enabled: input.phone_enabled ?? current.phone_enabled,
      support_phone: input.support_phone === undefined ? current.support_phone : input.support_phone,
      whatsapp_enabled: input.whatsapp_enabled ?? current.whatsapp_enabled,
      whatsapp_number: input.whatsapp_number === undefined ? current.whatsapp_number : input.whatsapp_number,
    };
    const errors: Record<string, string[]> = {};
    if (next.email_enabled && !next.support_email) errors.support_email = ["Add a support email to enable email support"];
    if (next.phone_enabled && !next.support_phone) errors.support_phone = ["Add a phone number to enable phone support"];
    if (next.whatsapp_enabled && !next.whatsapp_number) errors.whatsapp_number = ["Add a WhatsApp number to enable WhatsApp"];
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: "Validation failed", errors });
    }

    const updated = await prisma.supportSettings.update({
      where: { id: 1 },
      data: { ...input, updated_by: req.auth!.userId },
    });
    return res.json({ message: "Support channels saved", settings: toPublicSupportSettings(updated, true) });
  }),
);

dashboardSupportRouter.get(
  "/unread-count",
  asyncHandler(async (req, res) => {
    const unread_count = await prisma.supportTicket.count({
      where: {
        AND: [
          staffOwnTierScope(req.auth!.role),
          { staff_unread: true },
          { status: { in: ["open", "in_progress", "waiting_requester"] } },
        ],
      },
    });
    return res.json({ unread_count });
  }),
);

dashboardSupportRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const parsed = staffListQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error, "Invalid query");
    const q = parsed.data;
    const { userId, role } = req.auth!;

    const scope = staffTicketScope(role);
    const ownScope = staffOwnTierScope(role);
    const filters: Prisma.SupportTicketWhereInput[] = [scope];
    if (q.status === "active") filters.push({ status: { in: [...ACTIVE_STATUSES] } });
    else if (q.status !== "all") filters.push({ status: q.status });
    if (q.channel) filters.push({ channel: q.channel });
    if (q.category) filters.push({ category: q.category });
    if (q.priority) filters.push({ priority: q.priority });
    if (q.tier) filters.push({ tier: q.tier });
    if (q.requester) filters.push({ requester_role: q.requester });
    if (q.assigned === "me") filters.push({ assigned_to_id: userId });
    if (q.assigned === "unassigned") filters.push({ assigned_to_id: null });
    if (q.unread === "1") filters.push({ staff_unread: true });
    if (q.q) {
      filters.push({
        OR: [
          { ticket_number: { contains: q.q } },
          { subject: { contains: q.q } },
          { requester: { email: { contains: q.q } } },
          { requester: { first_name: { contains: q.q } } },
          { requester: { last_name: { contains: q.q } } },
          { order: { order_number: { contains: q.q } } },
        ],
      });
    }
    const where: Prisma.SupportTicketWhereInput = { AND: filters };

    const [total, rows, grouped, unread, openChats, unassigned] = await Promise.all([
      prisma.supportTicket.count({ where }),
      prisma.supportTicket.findMany({
        where,
        orderBy: { last_message_at: "desc" },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: {
          ...ticketInclude,
          messages: { where: { is_internal: false }, orderBy: { id: "desc" }, take: 1 },
        },
      }),
      prisma.supportTicket.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
      prisma.supportTicket.count({
        where: { AND: [ownScope, { staff_unread: true }, { status: { in: ["open", "in_progress", "waiting_requester"] } }] },
      }),
      prisma.supportTicket.count({
        where: { AND: [scope, { channel: "live_chat" }, { status: { in: ["open", "in_progress", "waiting_requester"] } }] },
      }),
      prisma.supportTicket.count({
        where: { AND: [scope, { assigned_to_id: null }, { status: { in: ["open", "in_progress", "waiting_requester"] } }] },
      }),
    ]);

    const counts: Record<string, number> = {
      all: 0,
      active: 0,
      open: 0,
      in_progress: 0,
      waiting_requester: 0,
      resolved: 0,
      closed: 0,
    };
    for (const g of grouped) {
      counts[g.status] = g._count._all;
      counts.all += g._count._all;
      if ((ACTIVE_STATUSES as readonly string[]).includes(g.status)) counts.active += g._count._all;
    }

    return res.json({
      tickets: rows.map((row) =>
        toPublicTicket(row, { staff: true, preview: previewOf(row.messages[0]?.body ?? "") }),
      ),
      counts,
      summary: { unread, open_live_chats: openChats, unassigned },
      tier: staffTier(role),
      /** The super admin sees every tier; only his own tier's tickets need him. */
      all_tiers: role === "super_admin",
      pagination: { page: q.page, limit: q.limit, total, total_pages: Math.max(1, Math.ceil(total / q.limit)) },
    });
  }),
);

async function loadTicket(req: Request, res: Response): Promise<TicketRow | null> {
  const id = parseBigIntId(req.params.id);
  if (id == null) {
    res.status(404).json({ message: "Ticket not found" });
    return null;
  }
  const ticket = await prisma.supportTicket.findFirst({
    where: { AND: [{ id }, staffTicketScope(req.auth!.role)] },
    include: ticketInclude,
  });
  if (!ticket) {
    res.status(404).json({ message: "Ticket not found" });
    return null;
  }
  return ticket;
}

/** Stops a lower tier from touching tickets that already moved up. */
function ensureCanAct(req: Request, res: Response, ticket: TicketRow) {
  if (staffCanActOn(req.auth!.role, ticket.tier)) return true;
  res.status(403).json({
    message: "This ticket is no longer in your support tier",
    code: "SUPPORT_TIER_TOO_LOW",
  });
  return false;
}

async function systemNote(ticketId: bigint, req: Request, body: string, internal = false) {
  await prisma.supportMessage.create({
    data: {
      ticket_id: ticketId,
      author_id: req.auth!.userId,
      author_role: req.auth!.role,
      kind: "system",
      is_internal: internal,
      body,
    },
  });
}

async function notifyRequester(
  ticket: TicketRow,
  payload: { type: string; title: string; body: string },
) {
  // Vendors get a dashboard notification; shoppers see the unread badge in their account.
  if (ticket.requester_role !== "vendor") return;
  await notifyUser(ticket.requester_id, {
    ...payload,
    data: { ticket_id: ticket.id.toString(), ticket_number: ticket.ticket_number },
    link: requesterTicketLink(ticket.id),
  }).catch((error) => console.error("[support] notify failed", error));
}

dashboardSupportRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const query = ticketDetailQuerySchema.safeParse(req.query);
    if (!query.success) return validationError(res, query.error, "Invalid query");
    const ticket = await loadTicket(req, res);
    if (!ticket) return;

    const rows = await prisma.supportMessage.findMany({
      where: { ticket_id: ticket.id, id: { gt: BigInt(query.data.after ?? 0) } },
      orderBy: { id: "asc" },
      take: SUPPORT_MESSAGES_PER_TICKET,
      include: messageInclude,
    });

    // Reading never changes anything for another tier: only the tier that holds the ticket clears its unread flag.
    if (ticket.staff_unread && staffTier(req.auth!.role) === ticket.tier) {
      await prisma.supportTicket.updateMany({
        where: { id: ticket.id, staff_unread: true },
        data: { staff_unread: false },
      });
      ticket.staff_unread = false;
    }

    return res.json({
      ticket: toPublicTicket(ticket, { staff: true }),
      messages: rows.map((m) => toPublicMessage(m, { staff: true })),
      permissions: ticketPermissions(req.auth!.role, ticket),
    });
  }),
);

dashboardSupportRouter.post(
  "/:id/messages",
  replyLimiter,
  asyncHandler(async (req, res) => {
    const parsed = staffReplySchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);
    const ticket = await loadTicket(req, res);
    if (!ticket || !ensureCanAct(req, res, ticket)) return;
    const { body, internal } = parsed.data;

    if (!internal && ticket.status === "closed") {
      return res.status(409).json({
        message: "This conversation is closed. Reopen it before replying.",
        code: "SUPPORT_TICKET_CLOSED",
      });
    }

    const count = await prisma.supportMessage.count({ where: { ticket_id: ticket.id } });
    if (count >= SUPPORT_MESSAGES_PER_TICKET) {
      return res.status(409).json({ message: "This conversation reached its message limit.", code: "SUPPORT_TICKET_FULL" });
    }

    // The super admin stepping in on a lower tier's ticket: leave a note for that tier and do not take
    // over its assignment or clear its unread flag.
    const steppingIn = staffTier(req.auth!.role) !== ticket.tier;
    if (steppingIn) {
      const earlier = await prisma.supportMessage.count({
        where: { ticket_id: ticket.id, author_id: req.auth!.userId },
      });
      if (earlier === 0) {
        await systemNote(
          ticket.id,
          req,
          `${req.auth!.user.first_name} (super admin) stepped in on this tier ${ticket.tier} ticket.`,
          true,
        );
      }
    }

    if (!internal) {
      const nextStatus: SupportTicketStatus =
        ticket.status === "open" || ticket.status === "in_progress" || ticket.status === "waiting_requester"
          ? ticket.channel === "live_chat"
            ? "in_progress"
            : "waiting_requester"
          : ticket.status;
      const result = await prisma.supportTicket.updateMany({
        where: { id: ticket.id, tier: ticket.tier, status: { not: "closed" } },
        data: {
          status: nextStatus,
          assigned_to_id: steppingIn ? ticket.assigned_to_id : (ticket.assigned_to_id ?? req.auth!.userId),
          ...(steppingIn ? {} : { staff_unread: false }),
          requester_unread: true,
          last_message_at: new Date(),
        },
      });
      if (result.count === 0) {
        return res.status(409).json({
          message: "This ticket just changed (escalated or closed). Refresh and try again.",
          code: "SUPPORT_TICKET_CHANGED",
        });
      }
    }

    const message = await prisma.supportMessage.create({
      data: {
        ticket_id: ticket.id,
        author_id: req.auth!.userId,
        author_role: req.auth!.role,
        is_internal: internal,
        body,
      },
      include: messageInclude,
    });

    if (!internal) {
      await notifyRequester(ticket, {
        type: "support.reply",
        title: `Support replied on ${ticket.ticket_number}`,
        body: previewOf(body),
      });
    }

    return res.status(201).json({ message: toPublicMessage(message, { staff: true }) });
  }),
);

dashboardSupportRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const parsed = staffUpdateSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);
    const ticket = await loadTicket(req, res);
    if (!ticket || !ensureCanAct(req, res, ticket)) return;
    const input = parsed.data;

    const data: Prisma.SupportTicketUncheckedUpdateManyInput = {};
    if (input.priority) data.priority = input.priority;
    if (input.assign === "me") data.assigned_to_id = req.auth!.userId;
    if (input.assign === "none") data.assigned_to_id = null;

    let statusChanged = false;
    if (input.status && input.status !== ticket.status) {
      statusChanged = true;
      data.status = input.status;
      data.resolved_at = input.status === "resolved" ? new Date() : null;
      data.closed_at = input.status === "closed" ? new Date() : null;
      data.last_message_at = new Date();
      if (input.status !== "closed" && input.status !== "resolved") data.requester_unread = true;
    }

    // Guard on tier so a stale screen cannot overwrite an escalation.
    const result = await prisma.supportTicket.updateMany({
      where: { id: ticket.id, tier: ticket.tier },
      data,
    });
    if (result.count === 0) {
      return res.status(409).json({
        message: "This ticket just changed. Refresh and try again.",
        code: "SUPPORT_TICKET_CHANGED",
      });
    }

    if (statusChanged && input.status) {
      const label = input.status.replace(/_/g, " ");
      await systemNote(ticket.id, req, `Support marked this conversation as ${label}.`);
      await notifyRequester(ticket, {
        type: "support.status",
        title: `${ticket.ticket_number} is now ${label}`,
        body: ticket.subject,
      });
    }

    const row = await prisma.supportTicket.findUniqueOrThrow({
      where: { id: ticket.id },
      include: ticketInclude,
    });
    return res.json({
      message: "Ticket updated",
      ticket: toPublicTicket(row, { staff: true }),
      permissions: ticketPermissions(req.auth!.role, row),
    });
  }),
);

dashboardSupportRouter.post(
  "/:id/escalate",
  asyncHandler(async (req, res) => {
    const parsed = escalateSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);
    const ticket = await loadTicket(req, res);
    if (!ticket || !ensureCanAct(req, res, ticket)) return;

    const perms = ticketPermissions(req.auth!.role, ticket);
    if (!perms.can_escalate || perms.next_tier == null) {
      return res.status(409).json({
        message:
          ticket.status === "closed"
            ? "Reopen the ticket before escalating."
            : "Super admin is the final tier — there is nobody above to escalate to.",
        code: "SUPPORT_CANNOT_ESCALATE",
      });
    }

    const result = await prisma.supportTicket.updateMany({
      where: { id: ticket.id, tier: ticket.tier, status: { not: "closed" } },
      data: {
        tier: perms.next_tier,
        assigned_to_id: null,
        status: "open",
        resolved_at: null,
        staff_unread: true,
        priority: ticket.priority === "low" || ticket.priority === "normal" ? "high" : ticket.priority,
        last_message_at: new Date(),
      },
    });
    if (result.count === 0) {
      return res.status(409).json({
        message: "This ticket just changed. Refresh and try again.",
        code: "SUPPORT_TICKET_CHANGED",
      });
    }

    const tierName = perms.next_tier === 2 ? "a senior admin" : "the final appeal team";
    await systemNote(ticket.id, req, `Your request was escalated to ${tierName} for review.`);
    await systemNote(
      ticket.id,
      req,
      `Escalated to tier ${perms.next_tier} by ${req.auth!.user.first_name}: ${parsed.data.reason}`,
      true,
    );

    await notifyTierStaff(perms.next_tier, ticket, {
      type: "support.escalated",
      title: `Escalated: ${ticket.ticket_number}`,
      body: `Tier ${perms.next_tier} · ${ticket.subject} — ${previewOf(parsed.data.reason, 80)}`,
    }).catch((error) => console.error("[support] notify failed", error));
    await notifyRequester(ticket, {
      type: "support.escalated",
      title: `${ticket.ticket_number} was escalated`,
      body: "A senior team member is now reviewing your request.",
    });

    const row = await prisma.supportTicket.findUniqueOrThrow({
      where: { id: ticket.id },
      include: ticketInclude,
    });
    return res.json({
      message: `Escalated to tier ${perms.next_tier}`,
      ticket: toPublicTicket(row, { staff: true }),
      permissions: ticketPermissions(req.auth!.role, row),
    });
  }),
);

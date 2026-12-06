import { Router, type Request, type Response } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { rateLimit } from "../lib/rateLimit.js";
import { notifyUser } from "../lib/notifications.js";
import { actorStoreIds } from "../lib/vendorAccess.js";
import {
  ACTIVE_STATUSES,
  createTicketWithMessage,
  ensureSupportSettings,
  messageInclude,
  notifyTierStaff,
  OPEN_STATUSES,
  previewOf,
  requesterTicketScope,
  staffTicketLink,
  SUPPORT_MESSAGES_PER_TICKET,
  SUPPORT_OPEN_TICKET_LIMIT,
  SUPPORT_REQUESTER_ROLES,
  ticketInclude,
  toPublicMessage,
  toPublicSupportSettings,
  toPublicTicket,
} from "../lib/support.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { parseBigIntId } from "../utils/ids.js";
import {
  createTicketSchema,
  replySchema,
  requesterListQuerySchema,
  SUPPORT_CATEGORIES_BY_ROLE,
  ticketDetailQuerySchema,
} from "../validators/support.js";

/**
 * Customer + vendor side of support (live chat, tickets, channel list).
 * Customers call it through the storefront proxy; vendors from the dashboard.
 * Live chat has no sockets (Passenger host): clients poll `GET /tickets/:id?after=<messageId>`.
 */
export const supportRouter = Router();

const byUser = (req: Request) => req.auth?.userId.toString() ?? "anon";

const createLimiter = rateLimit({
  name: "SUPPORT_CREATE",
  max: 8,
  windowMs: 60 * 60 * 1000,
  message: "You have opened a lot of support requests. Please wait a while before opening another.",
  key: byUser,
});
const replyLimiter = rateLimit({
  name: "SUPPORT_REPLY",
  max: 40,
  windowMs: 10 * 60 * 1000,
  message: "You are sending messages too quickly. Please slow down.",
  key: byUser,
});

function validationError(
  res: Response,
  error: { flatten: () => { fieldErrors: unknown } },
  message = "Validation failed",
) {
  return res.status(400).json({ message, errors: error.flatten().fieldErrors });
}

/** Public: which channels are on, plus contact details for email / phone / WhatsApp. */
supportRouter.get(
  "/channels",
  asyncHandler(async (_req, res) => {
    const settings = await ensureSupportSettings();
    return res.json(toPublicSupportSettings(settings));
  }),
);

supportRouter.use(requireAuth, requireRoles(...SUPPORT_REQUESTER_ROLES));

supportRouter.get(
  "/unread-count",
  asyncHandler(async (req, res) => {
    const scope = await requesterTicketScope(req.auth!.userId, req.auth!.role);
    const unread_count = await prisma.supportTicket.count({
      where: { AND: [scope, { requester_unread: true }] },
    });
    return res.json({ unread_count });
  }),
);

supportRouter.get(
  "/tickets",
  asyncHandler(async (req, res) => {
    const parsed = requesterListQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error, "Invalid query");
    const { page, limit, status, channel } = parsed.data;

    const scope = await requesterTicketScope(req.auth!.userId, req.auth!.role);
    const filters: Prisma.SupportTicketWhereInput[] = [scope];
    if (status === "active") filters.push({ status: { in: [...ACTIVE_STATUSES] } });
    else if (status !== "all") filters.push({ status });
    if (channel) filters.push({ channel });
    const where: Prisma.SupportTicketWhereInput = { AND: filters };

    const [total, rows, grouped, unread] = await Promise.all([
      prisma.supportTicket.count({ where }),
      prisma.supportTicket.findMany({
        where,
        orderBy: { last_message_at: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          ...ticketInclude,
          messages: { where: { is_internal: false }, orderBy: { id: "desc" }, take: 1 },
        },
      }),
      prisma.supportTicket.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
      prisma.supportTicket.count({ where: { AND: [scope, { requester_unread: true }] } }),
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
        toPublicTicket(row, { staff: false, preview: previewOf(row.messages[0]?.body ?? "") }),
      ),
      counts,
      unread_count: unread,
      pagination: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
    });
  }),
);

/** The order a ticket may reference: a shopper's own order, or one containing the store's products. */
async function resolveOrder(req: Request, orderNumber: string) {
  const { userId, role } = req.auth!;
  if (role === "vendor") {
    const storeIds = (await actorStoreIds(userId, role)) ?? [];
    if (storeIds.length === 0) return null;
    return prisma.order.findFirst({
      where: {
        order_number: orderNumber,
        items: { some: { product: { vendor_id: { in: storeIds } } } },
      },
      select: { id: true },
    });
  }
  return prisma.order.findFirst({
    where: { order_number: orderNumber, user_id: userId },
    select: { id: true },
  });
}

supportRouter.post(
  "/tickets",
  createLimiter,
  asyncHandler(async (req, res) => {
    const parsed = createTicketSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);
    const input = parsed.data;
    const { userId, role, user } = req.auth!;
    const requesterRole = role === "vendor" ? "vendor" : "customer";

    const settings = await ensureSupportSettings();
    const enabled = input.channel === "live_chat" ? settings.live_chat_enabled : settings.ticket_enabled;
    if (!enabled) {
      return res.status(403).json({
        message:
          input.channel === "live_chat"
            ? "Live chat is currently unavailable. Please raise a ticket instead."
            : "Support tickets are currently unavailable.",
        code: "SUPPORT_CHANNEL_DISABLED",
      });
    }

    if (!SUPPORT_CATEGORIES_BY_ROLE[requesterRole].includes(input.category)) {
      return res.status(400).json({
        message: "Validation failed",
        errors: { category: ["Pick a topic from the list"] },
      });
    }

    let orderId: bigint | undefined;
    if (input.order_number) {
      const order = await resolveOrder(req, input.order_number);
      if (!order) {
        return res.status(400).json({
          message: "Validation failed",
          errors: { order_number: ["We could not find that order on your account"] },
        });
      }
      orderId = order.id;
    }

    // One live chat at a time: keep talking in the open one.
    if (input.channel === "live_chat") {
      const existing = await prisma.supportTicket.findFirst({
        where: {
          requester_id: userId,
          channel: "live_chat",
          status: { in: [...OPEN_STATUSES] },
        },
        select: { id: true },
      });
      if (existing) {
        await prisma.$transaction([
          prisma.supportMessage.create({
            data: { ticket_id: existing.id, author_id: userId, author_role: role, body: input.message },
          }),
          prisma.supportTicket.update({
            where: { id: existing.id },
            data: { staff_unread: true, requester_unread: false, last_message_at: new Date() },
          }),
        ]);
        const row = await prisma.supportTicket.findUniqueOrThrow({
          where: { id: existing.id },
          include: ticketInclude,
        });
        return res.status(200).json({
          message: "Message sent to your open chat",
          existing: true,
          ticket: toPublicTicket(row, { staff: false }),
        });
      }
    } else {
      const openCount = await prisma.supportTicket.count({
        where: {
          requester_id: userId,
          channel: "ticket",
          status: { in: [...OPEN_STATUSES] },
        },
      });
      if (openCount >= SUPPORT_OPEN_TICKET_LIMIT) {
        return res.status(409).json({
          message: `You already have ${SUPPORT_OPEN_TICKET_LIMIT} open tickets. Close or wait for some to be resolved first.`,
          code: "SUPPORT_TICKET_LIMIT",
        });
      }
    }

    const storeIds = role === "vendor" ? ((await actorStoreIds(userId, role)) ?? []) : [];
    const subject =
      input.subject ?? (input.channel === "live_chat" ? "Live chat" : previewOf(input.message, 80));

    const ticket = await createTicketWithMessage({
      data: {
        channel: input.channel,
        category: input.category,
        priority: input.priority,
        subject,
        requester_id: userId,
        requester_role: requesterRole,
        vendor_id: storeIds[0] ?? null,
        order_id: orderId ?? null,
      },
      authorId: userId,
      authorRole: role,
      body: input.message,
    });

    const who = `${user.first_name} ${user.last_name}`.trim() || user.email;
    await notifyTierStaff(1, ticket, {
      type: input.channel === "live_chat" ? "support.chat.new" : "support.ticket.new",
      title:
        input.channel === "live_chat"
          ? `New live chat from ${who}`
          : `New ${requesterRole} ticket ${ticket.ticket_number}`,
      body: `${who}: ${previewOf(input.message)}`,
    }).catch((error) => console.error("[support] notify failed", error));

    return res.status(201).json({
      message: input.channel === "live_chat" ? "Chat started" : "Ticket created",
      existing: false,
      ticket: toPublicTicket(ticket, { staff: false }),
    });
  }),
);

async function loadOwnTicket(req: Request, res: Response) {
  const id = parseBigIntId(req.params.id);
  if (id == null) {
    res.status(404).json({ message: "Ticket not found" });
    return null;
  }
  const scope = await requesterTicketScope(req.auth!.userId, req.auth!.role);
  const ticket = await prisma.supportTicket.findFirst({
    where: { AND: [{ id }, scope] },
    include: ticketInclude,
  });
  if (!ticket) {
    res.status(404).json({ message: "Ticket not found" });
    return null;
  }
  return ticket;
}

supportRouter.get(
  "/tickets/:id",
  asyncHandler(async (req, res) => {
    const query = ticketDetailQuerySchema.safeParse(req.query);
    if (!query.success) return validationError(res, query.error, "Invalid query");
    const ticket = await loadOwnTicket(req, res);
    if (!ticket) return;

    const after = query.data.after ?? 0;
    const rows = await prisma.supportMessage.findMany({
      where: { ticket_id: ticket.id, is_internal: false, id: { gt: BigInt(after) } },
      orderBy: { id: "asc" },
      take: SUPPORT_MESSAGES_PER_TICKET,
      include: messageInclude,
    });

    if (ticket.requester_unread) {
      await prisma.supportTicket.updateMany({
        where: { id: ticket.id, requester_unread: true },
        data: { requester_unread: false },
      });
      ticket.requester_unread = false;
    }

    return res.json({
      ticket: toPublicTicket(ticket, { staff: false }),
      messages: rows.map((m) => toPublicMessage(m, { staff: false })),
    });
  }),
);

supportRouter.post(
  "/tickets/:id/messages",
  replyLimiter,
  asyncHandler(async (req, res) => {
    const parsed = replySchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);
    const ticket = await loadOwnTicket(req, res);
    if (!ticket) return;

    if (ticket.status === "closed") {
      return res.status(409).json({
        message: "This conversation is closed. Start a new request if you still need help.",
        code: "SUPPORT_TICKET_CLOSED",
      });
    }

    const messageCount = await prisma.supportMessage.count({ where: { ticket_id: ticket.id } });
    if (messageCount >= SUPPORT_MESSAGES_PER_TICKET) {
      return res.status(409).json({
        message: "This conversation reached its message limit. Please open a new request.",
        code: "SUPPORT_TICKET_FULL",
      });
    }

    const reopened = ticket.status === "resolved" || ticket.status === "waiting_requester";
    const result = await prisma.supportTicket.updateMany({
      where: { id: ticket.id, status: { not: "closed" } },
      data: {
        ...(reopened ? { status: ticket.assigned_to_id ? "in_progress" : "open", resolved_at: null } : {}),
        staff_unread: true,
        requester_unread: false,
        last_message_at: new Date(),
      },
    });
    if (result.count === 0) {
      return res.status(409).json({
        message: "This conversation was just closed.",
        code: "SUPPORT_TICKET_CLOSED",
      });
    }

    const message = await prisma.supportMessage.create({
      data: {
        ticket_id: ticket.id,
        author_id: req.auth!.userId,
        author_role: req.auth!.role,
        body: parsed.data.body,
      },
      include: messageInclude,
    });

    if (ticket.assigned_to_id) {
      await notifyUser(ticket.assigned_to_id, {
        type: "support.reply",
        title: `Reply on ${ticket.ticket_number}`,
        body: previewOf(parsed.data.body),
        data: { ticket_id: ticket.id.toString() },
        link: staffTicketLink(ticket.id),
      }).catch((error) => console.error("[support] notify failed", error));
    } else if (reopened) {
      await notifyTierStaff(ticket.tier, ticket, {
        type: "support.reopened",
        title: `Ticket ${ticket.ticket_number} needs a reply`,
        body: previewOf(parsed.data.body),
      }).catch((error) => console.error("[support] notify failed", error));
    }

    return res.status(201).json({ message: toPublicMessage(message, { staff: false }) });
  }),
);

supportRouter.post(
  "/tickets/:id/close",
  asyncHandler(async (req, res) => {
    const ticket = await loadOwnTicket(req, res);
    if (!ticket) return;

    const result = await prisma.supportTicket.updateMany({
      where: { id: ticket.id, status: { not: "closed" } },
      data: { status: "closed", closed_at: new Date(), last_message_at: new Date() },
    });
    if (result.count === 0) {
      return res.status(409).json({ message: "This conversation is already closed.", code: "SUPPORT_TICKET_CLOSED" });
    }
    await prisma.supportMessage.create({
      data: {
        ticket_id: ticket.id,
        author_id: req.auth!.userId,
        author_role: req.auth!.role,
        kind: "system",
        body: "The requester closed this conversation.",
      },
    });
    const row = await prisma.supportTicket.findUniqueOrThrow({
      where: { id: ticket.id },
      include: ticketInclude,
    });
    return res.json({ message: "Conversation closed", ticket: toPublicTicket(row, { staff: false }) });
  }),
);

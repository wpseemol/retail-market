import type { Response } from "express";
import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { env } from "../lib/env.js";
import {
  CHAT_RETENTION_MONTHS,
  countChatsDue,
  countHeldChats,
  getChatSettings,
  purgeExpiredChats,
} from "../lib/chatRetention.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { chatExportQuerySchema, chatRetentionSchema } from "../validators/dashboardChatData.js";

/**
 * Chat data tools. Admins and super admins can read the overview and download a backup of every chat
 * (deleted ones included) with the shopper's / store owner's email and phone, for reviewing or training
 * on behaviour. Only the super admin changes the auto-delete setting or purges. Roles are re-checked
 * against the database on every call.
 */
export const dashboardChatDataRouter = Router();
dashboardChatDataRouter.use(requireAuth, requireRoles("super_admin", "admin"));

async function assertActiveStaff(userId: bigint, res: Response) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deleted_at: null },
    select: { id: true, role: true, status: true },
  });
  if (!user || user.status !== "active" || (user.role !== "super_admin" && user.role !== "admin")) {
    res.status(403).json({ message: "Only an active admin or super admin can do this", code: "ADMIN_REQUIRED" });
    return null;
  }
  return user;
}

async function assertActiveSuperAdmin(userId: bigint, res: Response) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deleted_at: null },
    select: { id: true, role: true, status: true },
  });
  if (!user || user.status !== "active" || user.role !== "super_admin") {
    res.status(403).json({ message: "Only an active super admin can do this", code: "SUPER_ADMIN_REQUIRED" });
    return null;
  }
  return user;
}

async function overview(canConfigure: boolean) {
  const settings = await getChatSettings();
  const [chats, messages, due, held] = await Promise.all([
    prisma.storeChat.count(),
    prisma.storeChatMessage.count(),
    countChatsDue(settings.retention_months),
    countHeldChats(),
  ]);
  return {
    /** Only the super admin changes the setting or purges; admins just read and back up. */
    can_configure: canConfigure,
    /** Deleted chats waiting (admins only see them) until the clean-up removes them. */
    held_count: held,
    retention_months: settings.retention_months,
    options: CHAT_RETENTION_MONTHS,
    last_purge_at: settings.last_purge_at?.toISOString() ?? null,
    last_purge_count: settings.last_purge_count,
    due_count: due,
    totals: { chats, messages },
  };
}

dashboardChatDataRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    if (!(await assertActiveStaff(req.auth!.userId, res))) return;
    res.setHeader("Cache-Control", "no-store");
    return res.json(await overview(req.auth!.role === "super_admin"));
  }),
);

dashboardChatDataRouter.patch(
  "/",
  requireRoles("super_admin"),
  asyncHandler(async (req, res) => {
    const parsed = chatRetentionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
    }
    if (!(await assertActiveSuperAdmin(req.auth!.userId, res))) return;
    await getChatSettings();
    await prisma.chatSettings.update({
      where: { id: 1 },
      data: { retention_months: parsed.data.retention_months, updated_by: req.auth!.userId },
    });
    return res.json({
      message: parsed.data.retention_months
        ? `Deleted chats are now removed automatically ${parsed.data.retention_months} month(s) after they were deleted`
        : "Automatic chat deletion is off",
      ...(await overview(true)),
    });
  }),
);

/** Run the clean-up now instead of waiting for the next scheduled pass. */
dashboardChatDataRouter.post(
  "/purge",
  requireRoles("super_admin"),
  asyncHandler(async (req, res) => {
    if (!(await assertActiveSuperAdmin(req.auth!.userId, res))) return;
    const settings = await getChatSettings();
    if (!settings.retention_months) {
      return res.status(409).json({ message: "Turn on automatic deletion first", code: "RETENTION_OFF" });
    }
    const result = await purgeExpiredChats();
    return res.json({ message: `Deleted ${result.deleted} chat(s)`, deleted: result.deleted, ...(await overview(true)) });
  }),
);

// ─── Export ────────────────────────────────────────────────────────────────────────────────

const EXPORT_BATCH = 200;

/** CSV cell; values that a spreadsheet could run as a formula are prefixed with an apostrophe. */
function csvCell(value: unknown) {
  let text = value === null || value === undefined ? "" : String(value);
  // A plain phone number such as +8801… is safe as is; anything else starting with a formula character is not.
  if (/^[=+\-@\t\r]/.test(text) && !/^\+\d[\d ]*$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const CSV_HEADER = [
  "chat_id",
  "chat_kind",
  "store",
  "product",
  "product_url",
  "customer_id",
  "customer_name",
  "customer_role",
  "customer_email",
  "customer_phone",
  "deleted_by_customer_at",
  "message_id",
  "sender",
  "message",
  "message_product",
  "message_product_url",
  "sent_at",
];

dashboardChatDataRouter.get(
  "/export",
  asyncHandler(async (req, res) => {
    const parsed = chatExportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid query", errors: parsed.error.flatten().fieldErrors });
    }
    if (!(await assertActiveStaff(req.auth!.userId, res))) return;

    const { format } = parsed.data;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    res.setHeader("Content-Type", format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="niyenin-chats-${stamp}.${format}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (format === "csv") res.write(`\ufeff${CSV_HEADER.join(",")}\r\n`);
    else res.write(`{"exported_at":${JSON.stringify(new Date().toISOString())},"chats":[`);

    let cursor: bigint | undefined;
    let first = true;
    for (;;) {
      const chats = await prisma.storeChat.findMany({
        orderBy: { id: "asc" },
        take: EXPORT_BATCH,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: {
          vendor: { select: { id: true, shop_name: true } },
          product: { select: { id: true, name: true, slug: true } },
          customer: { select: { id: true, first_name: true, last_name: true, email: true, phone: true, role: true } },
          messages: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              side: true,
              staff: true,
              body: true,
              created_at: true,
              product: { select: { id: true, name: true, slug: true } },
            },
          },
        },
      });
      if (chats.length === 0) break;

      for (const chat of chats) {
        const customerName = `${chat.customer.first_name} ${chat.customer.last_name}`.trim();
        const storeName = chat.vendor?.shop_name ?? "Support team";
        const productUrl = chat.product ? `${env.frontendUrl}/shop/${chat.product.slug}` : "";

        if (format === "csv") {
          for (const m of chat.messages) {
            res.write(
              `${[
                chat.id,
                chat.vendor ? "store" : "support",
                storeName,
                chat.product?.name ?? "",
                productUrl,
                chat.customer.id,
                customerName,
                chat.customer.role,
                chat.customer.email,
                chat.customer.phone ?? "",
                chat.customer_deleted_at?.toISOString() ?? "",
                m.id,
                m.staff ? "website_support" : m.side,
                m.body,
                m.product?.name ?? "",
                m.product ? `${env.frontendUrl}/shop/${m.product.slug}` : "",
                m.created_at.toISOString(),
              ]
                .map(csvCell)
                .join(",")}\r\n`,
            );
          }
        } else {
          res.write(
            `${first ? "" : ","}${JSON.stringify({
              chat_id: chat.id.toString(),
              kind: chat.vendor ? "store" : "support",
              store: chat.vendor ? { id: chat.vendor.id.toString(), name: chat.vendor.shop_name } : null,
              product: chat.product
                ? { id: chat.product.id.toString(), name: chat.product.name, url: productUrl }
                : null,
              customer: {
                id: chat.customer.id.toString(),
                name: customerName,
                role: chat.customer.role,
                email: chat.customer.email,
                phone: chat.customer.phone,
              },
              created_at: chat.created_at.toISOString(),
              last_message_at: chat.last_message_at.toISOString(),
              deleted_by_customer_at: chat.customer_deleted_at?.toISOString() ?? null,
              messages: chat.messages.map((m) => ({
                id: m.id.toString(),
                sender: m.staff ? "website_support" : m.side,
                body: m.body,
                product: m.product
                  ? { id: m.product.id.toString(), name: m.product.name, url: `${env.frontendUrl}/shop/${m.product.slug}` }
                  : null,
                sent_at: m.created_at.toISOString(),
              })),
            })}`,
          );
          first = false;
        }
      }
      cursor = chats[chats.length - 1]!.id;
      if (chats.length < EXPORT_BATCH) break;
    }

    if (format === "json") res.write("]}");
    return res.end();
  }),
);

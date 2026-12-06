import { z } from "zod";
import { withSafeInput } from "./customerAuth.js";

export const SUPPORT_CHANNELS = ["live_chat", "ticket"] as const;
export const SUPPORT_STATUSES = [
  "open",
  "in_progress",
  "waiting_requester",
  "resolved",
  "closed",
] as const;
export const SUPPORT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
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

export type SupportChannelValue = (typeof SUPPORT_CHANNELS)[number];
export type SupportStatusValue = (typeof SUPPORT_STATUSES)[number];
export type SupportPriorityValue = (typeof SUPPORT_PRIORITIES)[number];
export type SupportCategoryValue = (typeof SUPPORT_CATEGORIES)[number];

/** Which categories each requester role may pick (mirrored in the storefront + dashboard). */
export const SUPPORT_CATEGORIES_BY_ROLE: Record<
  "customer" | "vendor",
  readonly SupportCategoryValue[]
> = {
  customer: [
    "order_issue",
    "dispute",
    "refund",
    "payment",
    "shipping",
    "product",
    "account",
    "technical",
    "other",
  ],
  vendor: ["order_issue", "dispute", "payout", "product", "store", "account", "technical", "other"],
};

export const SUPPORT_MESSAGE_MAX = 4000;
export const SUPPORT_SUBJECT_MAX = 150;

const messageBody = withSafeInput(
  z
    .string()
    .trim()
    .min(2, "Write at least 2 characters")
    .max(SUPPORT_MESSAGE_MAX, `Message must be ${SUPPORT_MESSAGE_MAX} characters or fewer`),
);

const optionalOrderNumber = z
  .union([
    z.literal(""),
    withSafeInput(
      z
        .string()
        .trim()
        .min(3, "Enter a valid order number")
        .max(40, "Order number is too long")
        .regex(/^[A-Za-z0-9._-]+$/, "Order number can use letters, numbers, dot, dash only"),
    ),
  ])
  .optional()
  .transform((value) => value || undefined);

export const createTicketSchema = z
  .object({
    channel: z.enum(SUPPORT_CHANNELS).default("ticket"),
    category: z.enum(SUPPORT_CATEGORIES).default("other"),
    priority: z.enum(SUPPORT_PRIORITIES).default("normal"),
    subject: z
      .union([
        z.literal(""),
        withSafeInput(
          z
            .string()
            .trim()
            .min(5, "Subject must be at least 5 characters")
            .max(SUPPORT_SUBJECT_MAX, `Subject must be ${SUPPORT_SUBJECT_MAX} characters or fewer`),
        ),
      ])
      .optional()
      .transform((value) => value || undefined),
    message: messageBody,
    order_number: optionalOrderNumber,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.channel === "ticket" && !value.subject) {
      ctx.addIssue({
        code: "custom",
        path: ["subject"],
        message: "Subject must be at least 5 characters",
      });
    }
  });

export type CreateTicketInput = z.infer<typeof createTicketSchema>;

export const replySchema = z.object({ body: messageBody }).strict();

const pageFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

const safeSearch = z
  .union([z.literal(""), withSafeInput(z.string().trim().max(100))])
  .optional()
  .transform((value) => value || undefined);

/** `after` = last message id the client already has (polling). */
const afterId = z.coerce.number().int().min(0).optional();

export const ticketDetailQuerySchema = z.object({ after: afterId });

/** Requester list (customer storefront + vendor dashboard). */
export const requesterListQuerySchema = z.object({
  ...pageFields,
  status: z.enum(["all", "active", ...SUPPORT_STATUSES]).default("all"),
  channel: z.enum(SUPPORT_CHANNELS).optional(),
});

/** Staff inbox. */
export const staffListQuerySchema = z.object({
  ...pageFields,
  status: z.enum(["all", "active", ...SUPPORT_STATUSES]).default("active"),
  channel: z.enum(SUPPORT_CHANNELS).optional(),
  category: z.enum(SUPPORT_CATEGORIES).optional(),
  priority: z.enum(SUPPORT_PRIORITIES).optional(),
  tier: z.coerce.number().int().min(1).max(3).optional(),
  requester: z.enum(["customer", "vendor"]).optional(),
  assigned: z.enum(["all", "me", "unassigned"]).default("all"),
  unread: z.enum(["0", "1"]).optional(),
  q: safeSearch,
});

export const staffReplySchema = z
  .object({ body: messageBody, internal: z.boolean().default(false) })
  .strict();

export const staffUpdateSchema = z
  .object({
    status: z.enum(SUPPORT_STATUSES).optional(),
    priority: z.enum(SUPPORT_PRIORITIES).optional(),
    assign: z.enum(["me", "none"]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");

export const escalateSchema = z
  .object({
    reason: withSafeInput(
      z
        .string()
        .trim()
        .min(3, "Add a short reason for the next tier")
        .max(1000, "Reason must be 1000 characters or fewer"),
    ),
  })
  .strict();

const optionalText = (max: number) =>
  z
    .union([z.literal(""), withSafeInput(z.string().trim().max(max))])
    .nullable()
    .optional()
    .transform((value) => (value === undefined ? undefined : value || null));

const contactEmail = z
  .union([
    z.literal(""),
    withSafeInput(z.string().trim().toLowerCase().email("Enter a valid email").max(255)),
  ])
  .nullable()
  .optional()
  .transform((value) => (value === undefined ? undefined : value || null));

const contactPhone = z
  .union([
    z.literal(""),
    withSafeInput(
      z
        .string()
        .trim()
        .max(30)
        .regex(/^\+?[0-9][0-9\s-]{5,28}$/, "Enter a valid phone number"),
    ),
  ])
  .nullable()
  .optional()
  .transform((value) => (value === undefined ? undefined : value || null));

export const updateSupportSettingsSchema = z
  .object({
    live_chat_enabled: z.boolean().optional(),
    ticket_enabled: z.boolean().optional(),
    email_enabled: z.boolean().optional(),
    support_email: contactEmail,
    phone_enabled: z.boolean().optional(),
    support_phone: contactPhone,
    whatsapp_enabled: z.boolean().optional(),
    whatsapp_number: contactPhone,
    hours_text: optionalText(200),
    response_time_text: optionalText(200),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.email_enabled && value.support_email === null) {
      ctx.addIssue({ code: "custom", path: ["support_email"], message: "Add a support email to enable email support" });
    }
    if (value.phone_enabled && value.support_phone === null) {
      ctx.addIssue({ code: "custom", path: ["support_phone"], message: "Add a phone number to enable phone support" });
    }
    if (value.whatsapp_enabled && value.whatsapp_number === null) {
      ctx.addIssue({ code: "custom", path: ["whatsapp_number"], message: "Add a WhatsApp number to enable WhatsApp" });
    }
  });

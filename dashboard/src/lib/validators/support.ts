import { z } from "zod";
import { firstZodError, withSafeInput } from "./safeInput";
import { SUPPORT_CATEGORIES, SUPPORT_MESSAGE_MAX, SUPPORT_PRIORITIES } from "../support";

export const supportMessageSchema = withSafeInput(
  z
    .string()
    .trim()
    .min(2, "Write at least 2 characters")
    .max(SUPPORT_MESSAGE_MAX, `Message must be at most ${SUPPORT_MESSAGE_MAX} characters`),
);

export const supportReplyFormSchema = z.object({ body: supportMessageSchema });
export type SupportReplyFormValues = z.infer<typeof supportReplyFormSchema>;

/** Vendor "new request" form — a ticket (subject required) or a live-chat opener. */
export const supportRequestFormSchema = z
  .object({
    channel: z.enum(["live_chat", "ticket"]),
    category: z.enum(SUPPORT_CATEGORIES),
    priority: z.enum(SUPPORT_PRIORITIES),
    subject: z.union([
      z.literal(""),
      withSafeInput(
        z.string().trim().min(5, "Subject must be at least 5 characters").max(150, "Subject must be at most 150 characters"),
      ),
    ]),
    /** UI switch — the order number field only exists while this is on. */
    link_order: z.boolean(),
    order_number: z.union([
      z.literal(""),
      withSafeInput(
        z
          .string()
          .trim()
          .min(3, "Enter a valid order number")
          .max(40, "Order number is too long")
          .regex(/^[A-Za-z0-9._-]+$/, "Use letters, numbers, dot or dash only"),
      ),
    ]),
    message: supportMessageSchema,
  })
  .superRefine((value, ctx) => {
    if (value.channel === "ticket" && value.subject.length < 5) {
      ctx.addIssue({ code: "custom", path: ["subject"], message: "Subject must be at least 5 characters" });
    }
    if (value.link_order && value.order_number.length < 3) {
      ctx.addIssue({ code: "custom", path: ["order_number"], message: "Enter the order number, or turn off “Link an order”" });
    }
  });
export type SupportRequestFormValues = z.infer<typeof supportRequestFormSchema>;

export const supportEscalateFormSchema = z.object({
  reason: withSafeInput(
    z.string().trim().min(3, "Add a short reason for the next tier").max(1000, "Reason must be at most 1000 characters"),
  ),
});
export type SupportEscalateFormValues = z.infer<typeof supportEscalateFormSchema>;

const optionalEmail = z.union([
  z.literal(""),
  withSafeInput(z.string().trim().email("Enter a valid email").max(255)),
]);
const optionalPhone = z.union([
  z.literal(""),
  withSafeInput(
    z
      .string()
      .trim()
      .max(30)
      .regex(/^\+?[0-9][0-9\s-]{5,28}$/, "Enter a valid phone number, e.g. +8801700000000"),
  ),
]);
const optionalText = (max: number) =>
  z.union([z.literal(""), withSafeInput(z.string().trim().max(max, `Must be at most ${max} characters`))]);

export const supportSettingsFormSchema = z
  .object({
    live_chat_enabled: z.boolean(),
    ticket_enabled: z.boolean(),
    email_enabled: z.boolean(),
    support_email: optionalEmail,
    phone_enabled: z.boolean(),
    support_phone: optionalPhone,
    whatsapp_enabled: z.boolean(),
    whatsapp_number: optionalPhone,
    hours_text: optionalText(200),
    response_time_text: optionalText(200),
  })
  .superRefine((v, ctx) => {
    if (v.email_enabled && !v.support_email) {
      ctx.addIssue({ code: "custom", path: ["support_email"], message: "Add a support email to enable email support" });
    }
    if (v.phone_enabled && !v.support_phone) {
      ctx.addIssue({ code: "custom", path: ["support_phone"], message: "Add a phone number to enable phone support" });
    }
    if (v.whatsapp_enabled && !v.whatsapp_number) {
      ctx.addIssue({ code: "custom", path: ["whatsapp_number"], message: "Add a WhatsApp number to enable WhatsApp" });
    }
  });
export type SupportSettingsFormValues = z.infer<typeof supportSettingsFormSchema>;

export { firstZodError };

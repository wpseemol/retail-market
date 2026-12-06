import { z } from "zod";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { findUnsafeInputReason } from "./customerAuth";
import { CUSTOMER_SUPPORT_CATEGORIES, SUPPORT_MESSAGE_MAX, SUPPORT_SUBJECT_MAX } from "@/lib/support";

type Messages = Dictionary["support"]["validation"];

function safe(schema: z.ZodString) {
  return schema.superRefine((value, ctx) => {
    const reason = findUnsafeInputReason(value);
    if (reason) ctx.addIssue({ code: "custom", message: reason });
  });
}

export function createSupportMessageSchema(m: Messages) {
  return safe(z.string().trim().min(2, m.messageShort).max(SUPPORT_MESSAGE_MAX, m.messageLong));
}

export function createSupportReplySchema(m: Messages) {
  return z.object({ body: createSupportMessageSchema(m) });
}
export type SupportReplyValues = z.infer<ReturnType<typeof createSupportReplySchema>>;

export function createSupportRequestSchema(m: Messages) {
  return z
    .object({
      channel: z.enum(["live_chat", "ticket"]),
      category: z.enum(CUSTOMER_SUPPORT_CATEGORIES),
      subject: z.union([
        z.literal(""),
        safe(z.string().trim().min(5, m.subjectShort).max(SUPPORT_SUBJECT_MAX, m.subjectLong)),
      ]),
      order_number: z.union([
        z.literal(""),
        safe(z.string().trim().min(3, m.orderInvalid).max(40, m.orderInvalid).regex(/^[A-Za-z0-9._-]+$/, m.orderInvalid)),
      ]),
      message: createSupportMessageSchema(m),
    })
    .superRefine((value, ctx) => {
      if (value.channel === "ticket" && value.subject.length < 5) {
        ctx.addIssue({ code: "custom", path: ["subject"], message: m.subjectShort });
      }
    });
}
export type SupportRequestValues = z.infer<ReturnType<typeof createSupportRequestSchema>>;

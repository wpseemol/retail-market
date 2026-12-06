import { z } from "zod";
import { CHAT_RETENTION_MONTHS } from "../lib/chatRetention.js";

/** `null` = keep chats forever; otherwise one of 1, 2, 3 or 6 months. */
export const chatRetentionSchema = z
  .object({
    retention_months: z
      .number()
      .int()
      .nullable()
      .refine((n) => n === null || (CHAT_RETENTION_MONTHS as readonly number[]).includes(n), {
        message: "Choose off, 1, 2, 3 or 6 months",
      }),
  })
  .strict();

export const chatExportQuerySchema = z.object({
  format: z.enum(["json", "csv"]).default("json"),
});

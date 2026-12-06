import { z } from "zod";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { CHAT_MESSAGE_MAX } from "@/lib/chat";
import { findUnsafeInputReason } from "./customerAuth";

type Messages = Dictionary["storeChat"]["validation"];

export function createChatMessageSchema(m: Messages) {
  return z.object({
    body: z
      .string()
      .trim()
      .min(1, m.required)
      .max(CHAT_MESSAGE_MAX, m.tooLong)
      .superRefine((value, ctx) => {
        const reason = findUnsafeInputReason(value);
        if (reason) ctx.addIssue({ code: "custom", message: reason });
      }),
  });
}
export type ChatMessageValues = z.infer<ReturnType<typeof createChatMessageSchema>>;

import { z } from "zod";
import { withSafeInput } from "./safeInput";
import { CHAT_MESSAGE_MAX } from "../storeChat";

export const storeChatReplySchema = z.object({
  body: withSafeInput(
    z
      .string()
      .trim()
      .min(1, "Write a message")
      .max(CHAT_MESSAGE_MAX, `Message must be at most ${CHAT_MESSAGE_MAX} characters`),
  ),
});
export type StoreChatReplyValues = z.infer<typeof storeChatReplySchema>;

/** Automatic chat deletion: "off" keeps chats forever, otherwise 1, 2, 3 or 6 months after the last message. */
export const CHAT_RETENTION_CHOICES = [
  { value: "off", label: "Off — keep chats forever" },
  { value: "1", label: "1 month" },
  { value: "2", label: "2 months" },
  { value: "3", label: "3 months" },
  { value: "6", label: "6 months" },
] as const;

export const chatRetentionFormSchema = z.object({
  retention: z.enum(["off", "1", "2", "3", "6"]),
});
export type ChatRetentionFormValues = z.infer<typeof chatRetentionFormSchema>;

/** Website support writes first to a shopper or a store owner. */
export const directMessageSchema = z.object({
  user_id: z.string().regex(/^\d{1,19}$/, "Pick who to message"),
  message: withSafeInput(
    z
      .string()
      .trim()
      .min(1, "Write a message")
      .max(CHAT_MESSAGE_MAX, `Message must be at most ${CHAT_MESSAGE_MAX} characters`),
  ),
});
export type DirectMessageValues = z.infer<typeof directMessageSchema>;

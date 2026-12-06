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

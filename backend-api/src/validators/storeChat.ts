import { z } from "zod";
import { withSafeInput } from "./customerAuth.js";

export const CHAT_MESSAGE_MAX = 2000;

export const chatSideSchema = z.enum(["customer", "store"]);

const chatBody = withSafeInput(
  z
    .string()
    .trim()
    .min(1, "Write a message")
    .max(CHAT_MESSAGE_MAX, `Message must be ${CHAT_MESSAGE_MAX} characters or fewer`),
);

const slug = z
  .string()
  .trim()
  .min(1)
  .max(220)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/i, "Invalid store slug");

/** `as` picks the side for users who are both a shopper and a store member. */
export const chatAsQuerySchema = z.object({ as: chatSideSchema.default("customer") });

export const chatThreadQuerySchema = z.object({
  as: chatSideSchema.default("customer"),
  after: z.coerce.number().int().min(0).optional(),
});

export const chatListQuerySchema = z.object({
  as: chatSideSchema.default("customer"),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});

export const startChatSchema = z.object({ store_slug: slug, message: chatBody }).strict();
export const sendChatSchema = z.object({ body: chatBody }).strict();
export const wsTicketSchema = z.object({ as: chatSideSchema.default("customer") }).strict();
export const storeSlugParamSchema = z.object({ slug });

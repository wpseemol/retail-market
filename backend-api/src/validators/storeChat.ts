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

/**
 * Who answers is decided by the server:
 * - `product_id` → the store that sells that product (moderators if the product has no store)
 * - only `store_slug` → that store (the "Chat with store" button on a store page)
 * - neither → moderators (platform support chat)
 */
export const startChatSchema = z
  .object({
    store_slug: slug.optional(),
    product_id: z
      .string()
      .trim()
      .regex(/^\d{1,19}$/, "Invalid product")
      .optional(),
    message: chatBody,
  })
  .strict();
/** `product_id` (shoppers only) shows that product as a card in the message. */
export const sendChatSchema = z
  .object({
    body: chatBody,
    product_id: z
      .string()
      .trim()
      .regex(/^\d{1,19}$/, "Invalid product")
      .optional(),
  })
  .strict();
/** Super admin / admin write first to a shopper or a store owner ("Message" in the dashboard). */
export const directChatSchema = z
  .object({
    user_id: z
      .string()
      .trim()
      .regex(/^\d{1,19}$/, "Pick who to message"),
    message: chatBody,
  })
  .strict();
export const directTargetsQuerySchema = z
  .object({
    q: withSafeInput(z.string().trim().max(80, "Search is too long")).optional(),
  })
  .strict();
export const wsTicketSchema = z.object({ as: chatSideSchema.default("customer") }).strict();
export const storeSlugParamSchema = z.object({ slug });

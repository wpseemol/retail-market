import { z } from "zod";
import {
  HERO_SLIDER_CURSOR_HOTSPOTS,
  HERO_SLIDER_CURSOR_SIZES,
  HERO_SLIDER_CURSOR_STYLES,
  HERO_SLIDER_IMAGE_ANIMATIONS,
  HERO_SLIDER_TEXT_ANIMATIONS,
  HOME_BLOCK_KEYS,
} from "../lib/homeBlocks.js";
import { withSafeInput } from "./customerAuth.js";
import { isForeignCurrency, TAKA_ONLY_MESSAGE } from "./homeHero.js";
import { updateWelcomeModalSchema } from "./welcomeModal.js";

/** CMS home-block path param (`:key`). */
export const homeBlockKeySchema = z.enum(HOME_BLOCK_KEYS);

const safe = (min: number, max: number) =>
  withSafeInput(z.string().trim().min(min).max(max));
const safeOpt = (max: number) => withSafeInput(z.string().trim().max(max));
const percent = z.coerce.number().int().min(0).max(100);
const path = safe(1, 500);

/**
 * Optional cursor icon path. Empty = built-in triangle. It ends up inside a CSS `url()`, so only
 * plain path/URL characters are allowed (no quotes, parentheses, spaces or backslashes).
 */
const cursorImagePath = safeOpt(500).refine(
  (v) =>
    v === "" ||
    /^\/[A-Za-z0-9._~\-/%]+$/.test(v) ||
    /^https?:\/\/[A-Za-z0-9._~\-/%:]+$/i.test(v),
  { message: "Cursor icon must be an uploaded image path" },
);

/** Storefront-relative path (`/shop/slug`). Rejects schemes and protocol-relative URLs. */
const storefrontHref = safe(1, 300).superRefine((value, ctx) => {
  if (!value.startsWith("/") || value.startsWith("//")) {
    ctx.addIssue({
      code: "custom",
      message: "Link must start with / (e.g. /shop/your-product-slug)",
    });
    return;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    ctx.addIssue({ code: "custom", message: "Link cannot use a URL scheme" });
  }
});

/** Legacy `/shop?product=slug` → canonical `/shop/slug`. */
const promoCtaHref = storefrontHref.transform((value) => {
  const match = value.match(/^\/shop\/?\?product=([^&/#]+)/i);
  if (!match?.[1]) return value;
  try {
    return `/shop/${decodeURIComponent(match[1])}`;
  } catch {
    return `/shop/${match[1]}`;
  }
});
const nullablePercent = z
  .union([z.coerce.number().int().min(0).max(100), z.null()])
  .optional()
  .transform((v) => v ?? null);
const sortEnum = z.enum([
  "newest",
  "default",
  "price-asc",
  "price-desc",
  "name-asc",
]);

export const homeBlockContentSchemas = {
  welcome_modal: updateWelcomeModalSchema,
  featured: z.object({
    items: z
      .array(
        z.object({
          title: safe(1, 80),
          description: safe(1, 160),
          icon: path,
          alt: safe(1, 120),
        }),
      )
      .min(1)
      .max(8),
  }),
  deals_banner: z.object({
    cards: z
      .array(
        z.object({
          title_top: safe(1, 60),
          title_bottom: safe(1, 60),
          discount_percent: percent,
          image: path,
          alt: safe(1, 120),
          href: safe(1, 300),
          cta_label: safe(1, 40),
        }),
      )
      .min(1)
      .max(8),
  }),
  product_groups: z.object({
    title: safe(1, 80),
    note: safeOpt(300).optional(),
  }),
  hero_slider: z.object({
    autoplay_ms: z.coerce.number().int().min(2000).max(20000),
    image_animation: z.enum(HERO_SLIDER_IMAGE_ANIMATIONS).default("slide"),
    image_animation_ms: z.coerce.number().int().min(300).max(2000).default(820),
    text_animation: z.enum(HERO_SLIDER_TEXT_ANIMATIONS).default("slide"),
    text_animation_ms: z.coerce.number().int().min(300).max(2000).default(620),
    cursor_style: z.enum(HERO_SLIDER_CURSOR_STYLES).default("triangle"),
    cursor_size: z.enum(HERO_SLIDER_CURSOR_SIZES).default("medium"),
    cursor_image: cursorImagePath.default(""),
    cursor_hotspot: z.enum(HERO_SLIDER_CURSOR_HOTSPOTS).default("top_left"),
    slides: z
      .array(
        z.object({
          eyebrow: safe(1, 120),
          headline: safe(2, 200),
          subtext: safeOpt(300).optional(),
          discount_percent: nullablePercent,
          price_label: safeOpt(40)
            .refine((v) => !isForeignCurrency(v), { message: TAKA_ONLY_MESSAGE })
            .optional(),
          cta_label: safe(1, 40),
          cta_href: promoCtaHref,
          bg_image: path,
          product_image: path,
          product_image_alt: safe(1, 120),
        }),
      )
      .min(1)
      .max(8),
  }),
  promo_slider: z.object({
    bg_image: path,
    autoplay_ms: z.coerce.number().int().min(2000).max(20000),
    slides: z
      .array(
        z.object({
          price: safe(1, 40).refine((v) => !isForeignCurrency(v), {
            message: TAKA_ONLY_MESSAGE,
          }),
          tagline: safe(1, 60),
          highlight_text: safe(1, 40),
          sub_highlight: safe(1, 40),
          category_tag: safe(1, 40),
          title_line1: safe(1, 80),
          title_line2: safe(1, 80),
          cta_label: safe(1, 40),
          cta_href: promoCtaHref,
          image: path,
          image_alt: safe(1, 120),
        }),
      )
      .min(1)
      .max(8),
  }),
  best_sellers: z.object({
    title: safe(1, 80),
    promo_badge: safe(1, 40),
    promo_headline: safe(1, 120),
    promo_discount_percent: percent,
    promo_cta_label: safe(1, 40),
    promo_cta_href: safe(1, 300),
    promo_image: path,
    product_sort: sortEnum,
    product_limit: z.coerce.number().int().min(4).max(24),
  }),
  latest_products: z.object({
    title: safe(1, 80),
    sidebar_title: safe(1, 80),
    product_sort: sortEnum,
    product_limit: z.coerce.number().int().min(4).max(24),
    sidebar_limit: z.coerce.number().int().min(2).max(12),
  }),
  deals_of_day: z.object({
    title: safe(1, 80),
    left_badge: safe(1, 40),
    left_headline: safe(1, 120),
    left_cta_label: safe(1, 40),
    left_cta_href: storefrontHref,
    left_image: path,
    left_bg: path,
    autoplay_ms: z.coerce.number().int().min(2000).max(20000),
    deal_ends_at: safe(1, 40),
    center_slides: z
      .array(
        z.object({
          brand: safe(1, 60),
          title: safe(1, 80),
          subtitle: safe(1, 120),
          price: z.coerce.number().min(0).max(10_000_000),
          original_price: z.coerce.number().min(0).max(10_000_000),
          discount_percent: percent,
          rating: z.coerce.number().int().min(0).max(5),
          main_image: path,
          thumb_image: path,
          alt: safe(1, 120),
          href: storefrontHref,
        }),
      )
      .min(1)
      .max(8),
    right_slides: z
      .array(
        z.object({
          name: safe(1, 120),
          price: z.coerce.number().min(0).max(10_000_000),
          original_price: z.coerce.number().min(0).max(10_000_000),
          discount_percent: percent,
          rating: z.coerce.number().int().min(0).max(5),
          available: z.coerce.number().int().min(0).max(1_000_000),
          sold_out: z.coerce.number().int().min(0).max(1_000_000),
          main_image: path,
          thumb_image: path,
          alt: safe(1, 120),
          href: storefrontHref,
        }),
      )
      .min(1)
      .max(8),
  }),
  laptop_repair: z.object({
    badge_label: safe(1, 40),
    headline_line1: safe(1, 80),
    headline_line2: safe(1, 80),
    subtext: safeOpt(200).optional(),
    offer_percent: percent,
    offer_label: safe(1, 40),
    cta_label: safe(1, 40),
    cta_href: safe(1, 300),
    bg_image: path,
    product_image: path,
  }),
  top_brands: z.object({
    title: safe(1, 80),
    see_all_label: safe(1, 40),
    see_all_href: safe(1, 300),
    brands: z
      .array(
        z.object({
          name: safe(1, 60),
          href: safe(1, 300),
          image: z
            .union([path, z.literal(""), z.null()])
            .transform((v) => (v === "" ? null : v))
            .optional(),
        }),
      )
      .min(1)
      .max(16),
  }),
} as const;

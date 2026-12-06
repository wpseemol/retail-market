import { z } from "zod";
import { validateSafeImageFile, withSafeInput } from "./safeInput";

export const HOME_BLOCK_IMAGE_MAX_BYTES = 1 * 1024 * 1024;

export function validateHomeBlockImageFile(file: File | null | undefined) {
  return validateSafeImageFile(file, HOME_BLOCK_IMAGE_MAX_BYTES, "Home image");
}

const safe = (min: number, max: number, label: string) =>
  withSafeInput(
    z
      .string()
      .trim()
      .min(min, `${label} is required`)
      .max(max, `${label} is too long`),
  );

const safeOpt = (max: number) =>
  withSafeInput(z.string().trim().max(max));

/** Storefront is Bangladesh-only: price labels must use Taka (৳, Tk, BDT), never $ / USD. */
const FOREIGN_CURRENCY = /[$€£¥]|\b(usd|eur|gbp|dollars?)\b/i;
export const TAKA_ONLY_MESSAGE =
  "Use Taka (৳, Tk or BDT). Dollar and other currencies are not allowed.";
export const isForeignCurrency = (value: string) => FOREIGN_CURRENCY.test(value);

const percent = z.number().int().min(0).max(100);
const path = safe(1, 500, "Image path");

/** Storefront-relative path only (`/shop/slug`, `/shop?category=…`). No absolute URLs. */
export const storefrontHref = (label: string) =>
  withSafeInput(
    z
      .string()
      .trim()
      .min(1, `${label} is required`)
      .max(300, `${label} is too long`),
  ).superRefine((value, ctx) => {
    if (!value.startsWith("/") || value.startsWith("//")) {
      ctx.addIssue({
        code: "custom",
        message: `${label} must start with / (e.g. /shop/your-product-slug)`,
      });
      return;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
      ctx.addIssue({
        code: "custom",
        message: `${label} cannot use a URL scheme`,
      });
    }
  });

export const featuredItemSchema = z.object({
  title: safe(1, 80, "Title"),
  description: safe(1, 160, "Description"),
  icon: path,
  alt: safe(1, 120, "Alt text"),
});

export const featuredFormSchema = z.object({
  items: z.array(featuredItemSchema).min(1).max(8),
});

export const dealsCardSchema = z.object({
  title_top: safe(1, 60, "Title line 1"),
  title_bottom: safe(1, 60, "Title line 2"),
  discount_percent: percent,
  image: path,
  alt: safe(1, 120, "Alt text"),
  href: safe(1, 300, "Link"),
  cta_label: safe(1, 40, "CTA label"),
});

export const dealsBannerFormSchema = z.object({
  cards: z.array(dealsCardSchema).min(1).max(8),
});

export const laptopRepairFormSchema = z.object({
  badge_label: safe(1, 40, "Badge"),
  headline_line1: safe(1, 80, "Headline line 1"),
  headline_line2: safe(1, 80, "Headline line 2"),
  subtext: safeOpt(200),
  offer_percent: percent,
  offer_label: safe(1, 40, "Offer label"),
  cta_label: safe(1, 40, "CTA label"),
  cta_href: safe(1, 300, "CTA link"),
  bg_image: path,
  product_image: path,
});

export const topBrandItemSchema = z.object({
  name: safe(1, 60, "Brand name"),
  href: safe(1, 300, "Link"),
  image: z
    .union([path, z.literal(""), z.null()])
    .transform((v) => (v === "" ? null : v)),
});

export const topBrandsFormSchema = z.object({
  title: safe(1, 80, "Section title"),
  see_all_label: safe(1, 40, "See-all label"),
  see_all_href: safe(1, 300, "See-all link"),
  brands: z.array(topBrandItemSchema).min(1).max(16),
});

export const promoSlideSchema = z.object({
  price: safe(1, 40, "Price").refine((v) => !isForeignCurrency(v), {
    message: TAKA_ONLY_MESSAGE,
  }),
  tagline: safe(1, 60, "Tagline"),
  highlight_text: safe(1, 40, "Highlight"),
  sub_highlight: safe(1, 40, "Sub highlight"),
  category_tag: safe(1, 40, "Category tag"),
  title_line1: safe(1, 80, "Title line 1"),
  title_line2: safe(1, 80, "Title line 2"),
  cta_label: safe(1, 40, "CTA label"),
  cta_href: storefrontHref("Product / CTA link"),
  image: path,
  image_alt: safe(1, 120, "Image alt"),
});

export const promoSliderFormSchema = z.object({
  bg_image: path,
  autoplay_ms: z.number().int().min(2000).max(20000),
  slides: z.array(promoSlideSchema).min(1).max(8),
});

export const heroSlideSchema = z.object({
  eyebrow: safe(1, 120, "Eyebrow"),
  headline: safe(2, 200, "Headline"),
  subtext: safeOpt(300),
  discount_percent: z.number().int().min(0).max(100).nullable(),
  price_label: safeOpt(40).refine((v) => !isForeignCurrency(v), {
    message: TAKA_ONLY_MESSAGE,
  }),
  cta_label: safe(1, 40, "CTA label"),
  cta_href: storefrontHref("Product / CTA link"),
  bg_image: path,
  product_image: path,
  product_image_alt: safe(1, 120, "Image alt"),
});

/** Product image entrance (4 styles) and copy entrance (3 styles). Keep in sync with API + storefront. */
export const HERO_SLIDER_IMAGE_ANIMATIONS = ["slide", "zoom", "rise", "fade"] as const;
export type HeroImageAnimation = (typeof HERO_SLIDER_IMAGE_ANIMATIONS)[number];
export const HERO_SLIDER_TEXT_ANIMATIONS = ["slide", "rise", "fade"] as const;
export type HeroTextAnimation = (typeof HERO_SLIDER_TEXT_ANIMATIONS)[number];
export const HERO_SLIDER_CURSOR_HOTSPOTS = ["top_left", "center"] as const;
export type HeroCursorHotspot = (typeof HERO_SLIDER_CURSOR_HOTSPOTS)[number];

export const HERO_SLIDER_IMAGE_ANIMATION_OPTIONS: ReadonlyArray<{
  value: HeroImageAnimation;
  label: string;
  description: string;
}> = [
  { value: "slide", label: "Slide in", description: "Glides in from the side with a soft scale." },
  { value: "zoom", label: "Zoom in", description: "Grows from smaller to full size while fading in." },
  { value: "rise", label: "Rise up", description: "Floats up from below and settles." },
  { value: "fade", label: "Fade", description: "Fades in with a tiny zoom-out." },
];

export const HERO_SLIDER_TEXT_ANIMATION_OPTIONS: ReadonlyArray<{
  value: HeroTextAnimation;
  label: string;
  description: string;
}> = [
  { value: "slide", label: "Slide in", description: "Lines slide in from the side, one after another." },
  { value: "rise", label: "Rise up", description: "Lines float up one after another." },
  { value: "fade", label: "Fade", description: "Lines fade in one after another." },
];

export const HERO_SLIDER_CURSOR_STYLES = ["triangle", "arrow", "ring", "diamond", "custom"] as const;
export type HeroCursorStyle = (typeof HERO_SLIDER_CURSOR_STYLES)[number];
export const HERO_SLIDER_CURSOR_SIZES = ["small", "medium", "big"] as const;
export type HeroCursorSize = (typeof HERO_SLIDER_CURSOR_SIZES)[number];

/** Built-in SVG cursors are served by the storefront from `/cursors/{style}-{size}.svg`. */
export const HERO_SLIDER_CURSOR_STYLE_OPTIONS: ReadonlyArray<{
  value: HeroCursorStyle;
  label: string;
}> = [
  { value: "triangle", label: "Triangle" },
  { value: "arrow", label: "Arrow" },
  { value: "ring", label: "Ring" },
  { value: "diamond", label: "Diamond" },
  { value: "custom", label: "Upload my own" },
];

export const HERO_SLIDER_CURSOR_SIZE_OPTIONS: ReadonlyArray<{
  value: HeroCursorSize;
  label: string;
}> = [
  { value: "small", label: "Small (24 px)" },
  { value: "medium", label: "Medium (32 px)" },
  { value: "big", label: "Big (48 px)" },
];

/** Defaults for the slide-motion settings (also what "Reset motion" restores). */
export const HERO_MOTION_DEFAULTS = {
  image_animation: "slide",
  image_animation_ms: 820,
  text_animation: "slide",
  text_animation_ms: 620,
} as const;

export const HERO_SLIDER_CURSOR_HOTSPOT_OPTIONS: ReadonlyArray<{
  value: HeroCursorHotspot;
  label: string;
}> = [
  { value: "top_left", label: "Top-left tip (arrow-style icons)" },
  { value: "center", label: "Center (round / crosshair icons)" },
];

/** Optional cursor icon path. Empty means the built-in triangle. Same rule as the API. */
const cursorImage = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) =>
      v === "" ||
      /^\/[A-Za-z0-9._~\-/%]+$/.test(v) ||
      /^https?:\/\/[A-Za-z0-9._~\-/%:]+$/i.test(v),
    { message: "Cursor icon must be an uploaded image" },
  );

export const heroSliderFormSchema = z.object({
  autoplay_ms: z.number().int().min(2000).max(20000),
  image_animation: z.enum(HERO_SLIDER_IMAGE_ANIMATIONS),
  image_animation_ms: z.number().int().min(300).max(2000),
  text_animation: z.enum(HERO_SLIDER_TEXT_ANIMATIONS),
  text_animation_ms: z.number().int().min(300).max(2000),
  cursor_style: z.enum(HERO_SLIDER_CURSOR_STYLES),
  cursor_size: z.enum(HERO_SLIDER_CURSOR_SIZES),
  cursor_image: cursorImage,
  cursor_hotspot: z.enum(HERO_SLIDER_CURSOR_HOTSPOTS),
  slides: z.array(heroSlideSchema).min(1).max(8),
});

export const bestSellersFormSchema = z.object({
  title: safe(1, 80, "Section title"),
  promo_badge: safe(1, 40, "Promo badge"),
  promo_headline: safe(1, 120, "Promo headline"),
  promo_discount_percent: percent,
  promo_cta_label: safe(1, 40, "Promo CTA"),
  promo_cta_href: safe(1, 300, "Promo link"),
  promo_image: path,
  product_sort: z.enum(["newest", "default", "price-asc", "price-desc", "name-asc"]),
  product_limit: z.number().int().min(4).max(24),
});

export const latestProductsFormSchema = z.object({
  title: safe(1, 80, "Grid title"),
  sidebar_title: safe(1, 80, "Sidebar title"),
  product_sort: z.enum(["newest", "default", "price-asc", "price-desc", "name-asc"]),
  product_limit: z.number().int().min(4).max(24),
  sidebar_limit: z.number().int().min(2).max(12),
});

export const dealsOfDayFormSchema = z.object({
  title: safe(1, 80, "Section title"),
  left_badge: safe(1, 40, "Left badge"),
  left_headline: safe(1, 120, "Left headline"),
  left_cta_label: safe(1, 40, "Left CTA"),
  left_cta_href: safe(1, 300, "Left link"),
  left_image: path,
  left_bg: path,
  autoplay_ms: z.number().int().min(2000).max(20000),
  deal_ends_at: safe(1, 40, "Deal ends at"),
  center_slides: z
    .array(
      z.object({
        brand: safe(1, 60, "Brand"),
        title: safe(1, 80, "Title"),
        subtitle: safe(1, 120, "Subtitle"),
        price: z.number().min(0).max(10_000_000),
        original_price: z.number().min(0).max(10_000_000),
        discount_percent: z.number().int().min(0).max(100),
        rating: z.number().int().min(0).max(5),
        main_image: path,
        thumb_image: path,
        alt: safe(1, 120, "Alt text"),
        href: safe(1, 300, "Link"),
      }),
    )
    .min(1)
    .max(8),
  right_slides: z
    .array(
      z.object({
        name: safe(1, 120, "Name"),
        price: z.number().min(0).max(10_000_000),
        original_price: z.number().min(0).max(10_000_000),
        discount_percent: z.number().int().min(0).max(100),
        rating: z.number().int().min(0).max(5),
        available: z.number().int().min(0).max(1_000_000),
        sold_out: z.number().int().min(0).max(1_000_000),
        main_image: path,
        thumb_image: path,
        alt: safe(1, 120, "Alt text"),
        href: safe(1, 300, "Link"),
      }),
    )
    .min(1)
    .max(8),
});

export const productGroupsFormSchema = z.object({
  title: safe(1, 80, "Section title"),
  note: safeOpt(300),
});

export type FeaturedFormValues = z.infer<typeof featuredFormSchema>;
export type DealsBannerFormValues = z.infer<typeof dealsBannerFormSchema>;
export type LaptopRepairFormValues = z.infer<typeof laptopRepairFormSchema>;
export type TopBrandsFormValues = z.infer<typeof topBrandsFormSchema>;
export type PromoSliderFormValues = z.infer<typeof promoSliderFormSchema>;
export type HeroSliderFormValues = z.infer<typeof heroSliderFormSchema>;
export type BestSellersFormValues = z.infer<typeof bestSellersFormSchema>;
export type LatestProductsFormValues = z.infer<typeof latestProductsFormSchema>;
export type DealsOfDayFormValues = z.infer<typeof dealsOfDayFormSchema>;
export type ProductGroupsFormValues = z.infer<typeof productGroupsFormSchema>;

export const HOME_COMPONENT_META = [
  {
    key: "featured",
    label: "Featured USPs",
    type: "Icon row",
    where: "Below the hero — four trust / service tiles",
    description: "Short title + description + icon for each benefit.",
  },
  {
    key: "deals_banner",
    label: "Deals banner",
    type: "Promo cards",
    where: "Home mid-page — horizontal deal cards",
    description: "Discount cards with product image and shop link.",
  },
  {
    key: "product_groups",
    label: "Product groups",
    type: "Layout chrome",
    where: "Grouped product area on the home page",
    description: "Section title for the product groups block.",
  },
  {
    key: "promo_slider",
    label: "Promo slider",
    type: "Carousel",
    where: "Full-width promotional slideshow",
    description: "Slides with price, headlines, product art, and CTA.",
  },
  {
    key: "best_sellers",
    label: "Best sellers",
    type: "Products + promo",
    where: "Best sellers grid with left promo panel",
    description: "Promo copy/image plus product list settings.",
  },
  {
    key: "latest_products",
    label: "Latest products",
    type: "Products + sidebar",
    where: "Product grid with latest-items sidebar",
    description: "Titles and how many products to show.",
  },
  {
    key: "deals_of_day",
    label: "Deals of the day",
    type: "Deal layout",
    where: "Three-column deals block",
    description:
      "Left promo plus center/right product thumb sliders (strict image ratios).",
  },
  {
    key: "laptop_repair",
    label: "Laptop repair",
    type: "Full banner",
    where: "Dark repair / service banner near the bottom",
    description: "Badge, headlines, offer %, CTA, and images.",
  },
  {
    key: "top_brands",
    label: "Top brands",
    type: "Logo row",
    where: "Bottom brand logo strip",
    description: "Section title and each brand name / link / logo.",
  },
] as const;

export type HomeEditableKey = (typeof HOME_COMPONENT_META)[number]["key"];

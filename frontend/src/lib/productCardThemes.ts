/**
 * Storefront product-card themes. The super admin picks one under
 * Dashboard → Settings → Shop; the id is saved as `shop_card_theme`.
 *
 * Keep ids in sync with `backend-api/src/validators/siteSettings.ts` and
 * `dashboard/src/lib/productCardThemes.ts` (which draws the preview tiles).
 */
export const PRODUCT_CARD_THEMES = [
  "classic",
  "minimal",
  "elevated",
  "soft",
  "bold",
] as const;

export type ProductCardTheme = (typeof PRODUCT_CARD_THEMES)[number];

export const DEFAULT_PRODUCT_CARD_THEME: ProductCardTheme = "classic";

export function normalizeProductCardTheme(value: unknown): ProductCardTheme {
  return PRODUCT_CARD_THEMES.includes(value as ProductCardTheme)
    ? (value as ProductCardTheme)
    : DEFAULT_PRODUCT_CARD_THEME;
}

type RadiusKey = "none" | "lg" | "2xl" | "3xl";

/** Literal class names so Tailwind can see them. */
const RADIUS: Record<
  RadiusKey,
  { card: string; top: string; panel: string; wideImage: string; well: string }
> = {
  none: {
    card: "rounded-none",
    top: "rounded-t-none",
    panel: "rounded-b-none",
    wideImage: "rounded-none",
    well: "rounded-none",
  },
  lg: {
    card: "rounded-lg",
    top: "rounded-t-lg",
    panel: "rounded-b-lg",
    wideImage: "rounded-t-lg sm:rounded-l-lg sm:rounded-tr-none",
    well: "rounded-md",
  },
  "2xl": {
    card: "rounded-2xl",
    top: "rounded-t-2xl",
    panel: "rounded-b-2xl",
    wideImage: "rounded-t-2xl sm:rounded-l-2xl sm:rounded-tr-none",
    well: "rounded-xl",
  },
  "3xl": {
    card: "rounded-3xl",
    top: "rounded-t-3xl",
    panel: "rounded-b-3xl",
    wideImage: "rounded-t-3xl sm:rounded-l-3xl sm:rounded-tr-none",
    well: "rounded-2xl",
  },
};

export type CardBadgeStyle = "corner" | "tag" | "pill" | "block";
export type CardButtonShape = "rounded" | "pill" | "square";

export type ProductCardTokens = {
  radius: (typeof RADIUS)[RadiusKey];
  /** Background + border + shadow (+ hover border) of the card. */
  surface: string;
  /** Background behind the photo. */
  image: string;
  /** Centre the title, rating and price. */
  center: boolean;
  badge: CardBadgeStyle;
  button: CardButtonShape;
  /** Thick accent strip on top of the card. */
  accentBar: boolean;
  /** Extra classes on the product title. */
  title: string;
};

export const PRODUCT_CARD_TOKENS: Record<ProductCardTheme, ProductCardTokens> = {
  // Today's look: outlined card, green border on hover, diagonal NEW corner ribbon.
  classic: {
    radius: RADIUS.lg,
    surface: "bg-bg-surface border border-border-default hover:border-brand-primary",
    image: "bg-white dark:bg-bg-subtle",
    center: false,
    badge: "corner",
    button: "rounded",
    accentBar: false,
    title: "font-medium",
  },
  // Flat and airy: no frame until hover, square corners, outlined tag.
  minimal: {
    radius: RADIUS.none,
    surface: "bg-transparent border border-transparent hover:border-brand-primary",
    image: "bg-white dark:bg-bg-subtle",
    center: false,
    badge: "tag",
    button: "square",
    accentBar: false,
    title: "font-normal",
  },
  // Floating card: soft shadow, large radius, pill NEW badge.
  elevated: {
    radius: RADIUS["2xl"],
    surface:
      "bg-bg-surface border border-transparent shadow-[0_4px_18px_-6px_rgba(0,0,0,0.18)] hover:border-brand-primary dark:shadow-[0_4px_18px_-6px_rgba(0,0,0,0.65)]",
    image: "bg-white dark:bg-bg-subtle",
    center: false,
    badge: "pill",
    button: "rounded",
    accentBar: false,
    title: "font-semibold",
  },
  // Friendly: tinted card, very round, centred text, pill buttons.
  soft: {
    radius: RADIUS["3xl"],
    surface:
      "bg-brand-primary/5 border border-brand-primary/20 hover:border-brand-primary",
    image: "bg-white dark:bg-bg-subtle",
    center: true,
    badge: "pill",
    button: "pill",
    accentBar: false,
    title: "font-medium",
  },
  // Strong: dark frame, accent strip on top, square block badge.
  bold: {
    radius: RADIUS.none,
    surface:
      "bg-bg-surface border border-text-primary hover:border-brand-primary",
    image: "bg-bg-subtle",
    center: false,
    badge: "block",
    button: "square",
    accentBar: true,
    title: "font-bold uppercase tracking-wide",
  },
};

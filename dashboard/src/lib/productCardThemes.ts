/**
 * Storefront product-card themes the super admin can pick from (Settings → Shop).
 * Keep ids in sync with `backend-api/src/validators/siteSettings.ts` and
 * `frontend/src/lib/productCardThemes.ts` (which holds the real card styles).
 */
export const PRODUCT_CARD_THEMES = [
    "classic",
    "minimal",
    "elevated",
    "soft",
    "bold",
] as const;

export type ProductCardTheme = (typeof PRODUCT_CARD_THEMES)[number];

export const PRODUCT_CARD_THEME_OPTIONS: ReadonlyArray<{
    value: ProductCardTheme;
    label: string;
    description: string;
}> = [
    {
        value: "classic",
        label: "Classic",
        description: "Outlined card, green border on hover and a diagonal NEW corner ribbon. The default look.",
    },
    {
        value: "minimal",
        label: "Minimal",
        description: "Flat and airy: no frame until hover, square corners, outlined NEW tag.",
    },
    {
        value: "elevated",
        label: "Elevated",
        description: "Floating card with a soft shadow, large corners and a pill NEW badge.",
    },
    {
        value: "soft",
        label: "Soft",
        description: "Tinted, very round card with centred text and pill buttons.",
    },
    {
        value: "bold",
        label: "Bold",
        description: "Dark frame, green strip on top, uppercase titles and a square NEW block.",
    },
];

export function normalizeProductCardTheme(value: unknown): ProductCardTheme {
    return PRODUCT_CARD_THEMES.includes(value as ProductCardTheme)
        ? (value as ProductCardTheme)
        : "classic";
}

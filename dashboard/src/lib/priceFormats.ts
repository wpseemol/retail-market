/**
 * How the storefront writes a price. The super admin picks one for product cards and one
 * for the single product page (Settings → Shop). Keep ids in sync with
 * `backend-api/src/validators/siteSettings.ts` and `frontend/src/lib/money.ts`.
 */
export const PRICE_FORMATS = ["code", "tk", "symbol_after", "symbol_before"] as const;
export type PriceFormat = (typeof PRICE_FORMATS)[number];
export const DEFAULT_PRICE_FORMAT: PriceFormat = "code";

export function normalizePriceFormat(value: unknown): PriceFormat {
    return PRICE_FORMATS.includes(value as PriceFormat)
        ? (value as PriceFormat)
        : DEFAULT_PRICE_FORMAT;
}

/** Same output as the storefront's `formatPriceAs`. */
export function formatPriceAs(value: number, format: PriceFormat): string {
    const digits = value.toLocaleString("en-BD", {
        minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
        maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
    });
    switch (format) {
        case "tk":
            return `Tk ${digits}`;
        case "symbol_after":
            return `${digits}৳`;
        case "symbol_before":
            return `৳${digits}`;
        default:
            return `BDT ${digits}`;
    }
}

/** Same amount on every tile, so only the format changes between options. */
export const PREVIEW_AMOUNT = 25999;

export const PRICE_FORMAT_OPTIONS: ReadonlyArray<{
    value: PriceFormat;
    label: string;
}> = [
    { value: "code", label: "Currency code" },
    { value: "tk", label: "Tk prefix" },
    { value: "symbol_after", label: "Taka sign after" },
    { value: "symbol_before", label: "Taka sign before" },
];

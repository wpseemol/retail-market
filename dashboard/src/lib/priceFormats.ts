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

export const PRICE_FORMAT_OPTIONS: ReadonlyArray<{
    value: PriceFormat;
    label: string;
    /** Sample amount so each tile shows a different number, like the storefront examples. */
    sample: number;
}> = [
    { value: "code", label: "Currency code", sample: 82990 },
    { value: "tk", label: "Tk prefix", sample: 10800 },
    { value: "symbol_after", label: "Taka sign after", sample: 24999 },
    { value: "symbol_before", label: "Taka sign before", sample: 24999 },
];

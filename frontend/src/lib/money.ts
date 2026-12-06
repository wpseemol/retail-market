/** Storefront currency — Bangladeshi Taka. */
export const CURRENCY_CODE = "BDT" as const;
export const CURRENCY_LOCALE = "en-BD" as const;

/**
 * Format a product/cart amount as BDT (৳).
 * Whole-taka by default; keeps decimals when present.
 */
export function formatPrice(value: number): string {
  const amount = Number.isFinite(value) ? value : 0;
  const fractionDigits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString(CURRENCY_LOCALE, {
    style: "currency",
    currency: CURRENCY_CODE,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/**
 * How a price is written. The super admin picks one for product cards and one for the
 * product page under Dashboard → Settings → Shop. Keep ids in sync with the API.
 */
export const PRICE_FORMATS = ["code", "tk", "symbol_after", "symbol_before"] as const;
export type PriceFormat = (typeof PRICE_FORMATS)[number];
export const DEFAULT_PRICE_FORMAT: PriceFormat = "code";

export function normalizePriceFormat(value: unknown): PriceFormat {
  return PRICE_FORMATS.includes(value as PriceFormat) ? (value as PriceFormat) : DEFAULT_PRICE_FORMAT;
}

/** `BDT 82,990` · `Tk 10,800` · `24,999৳` · `৳24,999` */
export function formatPriceAs(value: number, format: PriceFormat): string {
  const amount = Number.isFinite(value) ? value : 0;
  const fractionDigits = Number.isInteger(amount) ? 0 : 2;
  const digits = amount.toLocaleString(CURRENCY_LOCALE, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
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

/** Whole-percent saving of `price` against `comparePrice` (0 when there is no offer). */
export function discountPercent(price: number, comparePrice?: number | null): number {
  if (!comparePrice || comparePrice <= price || comparePrice <= 0) return 0;
  return Math.round((1 - price / comparePrice) * 100);
}

export function formatPriceRange(min: number, max: number): string {
  if (max > min) return `${formatPrice(min)} - ${formatPrice(max)}`;
  return formatPrice(min);
}

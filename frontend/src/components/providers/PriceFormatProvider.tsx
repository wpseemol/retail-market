"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import {
  DEFAULT_PRICE_FORMAT,
  formatPriceAs,
  type PriceFormat,
} from "@/lib/money";

export type PriceSurface = "card" | "page";

type PriceFormats = Record<PriceSurface, PriceFormat>;

const PriceFormatContext = createContext<PriceFormats>({
  card: DEFAULT_PRICE_FORMAT,
  page: DEFAULT_PRICE_FORMAT,
});

/** Carries the super-admin chosen price formats (Settings → Shop) to every price. */
export function PriceFormatProvider({
  card,
  page,
  children,
}: {
  card: PriceFormat;
  page: PriceFormat;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ card, page }), [card, page]);
  return (
    <PriceFormatContext.Provider value={value}>{children}</PriceFormatContext.Provider>
  );
}

/** `const format = useFormatPrice("card")` → `format(24999)`. */
export function useFormatPrice(surface: PriceSurface = "card") {
  const formats = useContext(PriceFormatContext);
  const format = formats[surface];
  return useCallback((value: number) => formatPriceAs(value, format), [format]);
}

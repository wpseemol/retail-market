"use client";

import { useI18n } from "@/components/providers/LocaleProvider";
import { format } from "@/i18n/config";
import { useFormatPrice, type PriceSurface } from "@/components/providers/PriceFormatProvider";
import { discountPercent } from "@/lib/money";
import { cn } from "@/lib/utils";

type PriceSize = "xs" | "sm" | "md" | "lg";

/** Selling price keeps the bold green look; the old price is always smaller and struck through. */
const SIZES: Record<PriceSize, { price: string; old: string; off: string }> = {
  xs: {
    price: "text-xs font-semibold sm:text-[13px]",
    old: "text-[10px] sm:text-[11px]",
    off: "text-[9px] sm:text-[10px]",
  },
  sm: {
    price: "text-sm font-semibold",
    old: "text-[11px]",
    off: "text-[10px]",
  },
  md: {
    price: "text-[13px] font-semibold sm:text-[15px]",
    old: "text-[11px] sm:text-xs",
    off: "text-[10px] sm:text-[11px]",
  },
  lg: {
    price: "text-5.5 font-bold sm:text-2xl",
    old: "text-sm",
    off: "text-xs",
  },
};

type ProductPriceProps = {
  /** What the customer pays. */
  price: number;
  /** Original price before the offer. Only shown (struck through) when higher than `price`. */
  comparePrice?: number | null;
  size?: PriceSize;
  /** Which super-admin format applies: product `card` (default) or the single product `page`. */
  surface?: PriceSurface;
  /** Show the “-12%” chip next to the old price. */
  showPercent?: boolean;
  align?: "start" | "center";
  className?: string;
  priceClassName?: string;
};

/**
 * One price layout for every storefront surface:
 * - no offer → just the price
 * - offer → price (as before) + small line-through original price + optional “-x%”.
 */
export default function ProductPrice({
  price,
  comparePrice,
  size = "md",
  surface = "card",
  showPercent = true,
  align = "start",
  className,
  priceClassName,
}: ProductPriceProps) {
  const { t } = useI18n();
  const formatPrice = useFormatPrice(surface);
  const onSale = comparePrice != null && comparePrice > price;
  const percent = onSale ? discountPercent(price, comparePrice) : 0;
  const s = SIZES[size];

  return (
    <p
      className={cn(
        "m-0 flex flex-wrap items-baseline gap-x-1.5 gap-y-0 tabular-nums",
        align === "center" && "justify-center",
        className,
      )}
    >
      <span className="sr-only">{t.productPrice.salePrice}: </span>
      <data
        value={price}
        className={cn("text-brand-primary", s.price, priceClassName)}
      >
        {formatPrice(price)}
      </data>
      {onSale ? (
        <>
          <span className="sr-only">{t.productPrice.originalPrice}: </span>
          <del
            className={cn(
              "font-normal text-text-secondary/80 decoration-text-secondary/70",
              s.old,
            )}
          >
            {formatPrice(comparePrice)}
          </del>
          {showPercent && percent > 0 ? (
            <span
              className={cn(
                "rounded-sm bg-error/10 px-1 font-semibold leading-tight text-error",
                s.off,
              )}
            >
              <span className="sr-only">
                {format(t.productPrice.off, { percent })}
              </span>
              <span aria-hidden="true">-{percent}%</span>
            </span>
          ) : null}
        </>
      ) : null}
    </p>
  );
}

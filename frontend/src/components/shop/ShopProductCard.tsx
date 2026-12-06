"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ShopProduct, ShopViewMode } from "./types";
import { useAppDispatch } from "@/store/hooks";
import { addCartItem, buyNow, cartSnapshot } from "@/store/cartSlice";
import ProductPrice from "./ProductPrice";
import { useProductCardTheme } from "@/components/providers/ProductCardThemeProvider";
import {
    PRODUCT_CARD_TOKENS,
    type CardBadgeStyle,
    type CardButtonShape,
} from "@/lib/productCardThemes";
import { useWishlist } from "@/hooks/useWishlist";

/** Product photos stay centered in a square well (white so studio shots align in dark mode). */
function ProductThumb({
  src,
  alt,
  sizes,
  className,
}: {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
}) {
  const fit = `object-contain object-center ${className ?? ""}`;
  if (/^https?:\/\//i.test(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        className={`absolute inset-0 size-full ${fit}`}
      />
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={fit}
    />
  );
}

function StarRating({
    rating,
    reviewCount,
    size = 14,
    compact = false,
    centered = false,
}: {
    rating: number;
    reviewCount: number;
    size?: number;
    compact?: boolean;
    centered?: boolean;
}) {
    return (
        <div
            className={`flex min-w-0 items-center gap-1.5 ${centered ? "justify-center" : ""}`}
            aria-label={`Rating: ${rating} out of 5 stars, ${reviewCount} reviews`}
        >
            <div className="flex shrink-0 items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                    <svg
                        key={star}
                        width={size}
                        height={size}
                        viewBox="0 0 20 20"
                        fill={star <= rating ? "#FF8A00" : "none"}
                        stroke="#FF8A00"
                        strokeWidth="1.5"
                        aria-hidden="true"
                    >
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                ))}
            </div>
            <span
                className={`truncate text-xs text-text-secondary ${
                    compact ? "max-sm:text-[11px]" : ""
                }`}
            >
                ({reviewCount})
                <span className={compact ? "max-sm:hidden" : ""}> Reviews</span>
            </span>
        </div>
    );
}

function ActionButton({
    label,
    onClick,
    tooltipSide = "top",
    pressed,
    disabled,
    children,
}: {
    label: string;
    onClick?: () => void;
    tooltipSide?: "top" | "left";
    pressed?: boolean;
    disabled?: boolean;
    children: ReactNode;
}) {
    const tooltipPosition =
        tooltipSide === "left"
            ? "right-full top-1/2 -translate-y-1/2 mr-2.5"
            : "bottom-full left-1/2 -translate-x-1/2 mb-2.5";

    const arrowPosition =
        tooltipSide === "left"
            ? "left-full top-1/2 -translate-y-1/2 border-y-4 border-y-transparent border-l-4 border-l-[#1A1A1A] dark:border-l-white"
            : "top-full left-1/2 -translate-x-1/2 border-x-4 border-x-transparent border-t-4 border-t-[#1A1A1A] dark:border-t-white";

    return (
        <div className="relative inline-flex group/tip">
            <button
                type="button"
                aria-label={label}
                aria-pressed={pressed}
                aria-busy={disabled || undefined}
                title={label}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!disabled) onClick?.();
                }}
                className={`flex size-9 items-center justify-center rounded-full border shadow-sm transition-colors cursor-pointer sm:size-8 ${
                    pressed
                        ? "bg-brand-primary border-brand-primary text-white hover:bg-brand-hover hover:border-brand-hover"
                        : "bg-bg-surface border-border-default text-text-secondary hover:text-brand-primary hover:border-brand-primary"
                } ${disabled ? "opacity-70" : ""}`}
            >
                {children}
            </button>

            <span
                role="tooltip"
                className={`pointer-events-none absolute z-30 whitespace-nowrap rounded-ex bg-[#1A1A1A] dark:bg-white px-2.5 py-1 text-[11px] font-medium tracking-wide text-white dark:text-[#1A1A1A] opacity-0 scale-95 shadow-[0_6px_16px_rgba(0,0,0,0.18)] transition-all duration-150 ease-out group-hover/tip:opacity-100 group-hover/tip:scale-100 ${tooltipPosition}`}
            >
                {label}
                <span
                    aria-hidden="true"
                    className={`absolute h-0 w-0 ${arrowPosition}`}
                />
            </span>
        </div>
    );
}

function HeartIcon({ filled = false }: { filled?: boolean }) {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill={filled ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
        >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
    );
}

/** Eye — opens Quick View modal popup */
function EyeIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
        >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    );
}

/** Expand — opens the full product details page */
function ExpandIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <polyline points="15 3 21 3 21 9" />
            <polyline points="9 21 3 21 3 15" />
            <line x1="21" y1="3" x2="14" y2="10" />
            <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
    );
}

function CompareIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <rect x="3" y="3" width="7" height="18" rx="1" />
            <rect x="14" y="8" width="7" height="13" rx="1" />
        </svg>
    );
}

function CartIcon({ size = 14 }: { size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <circle cx="9" cy="21" r="1" />
            <circle cx="20" cy="21" r="1" />
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
        </svg>
    );
}

function CheckIcon({ size = 14 }: { size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <polyline points="20 6 9 17 4 12" />
        </svg>
    );
}

function BoltIcon({ size = 14 }: { size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
        >
            <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
        </svg>
    );
}

/** Slides away and fades out while the card is hovered / focused (touch screens keep it). */
const BADGE_HIDE =
    "pointer-events-none transition-[opacity,translate] duration-300 ease-out [@media(hover:hover)]:group-hover:-translate-x-3 [@media(hover:hover)]:group-hover:-translate-y-3 [@media(hover:hover)]:group-hover:opacity-0 [@media(hover:hover)]:group-focus-within:-translate-x-3 [@media(hover:hover)]:group-focus-within:-translate-y-3 [@media(hover:hover)]:group-focus-within:opacity-0 motion-reduce:transition-none";

/** The NEW badge changes shape with the selected card theme and hides on card hover. */
function NewBadge({ style = "corner" }: { style?: CardBadgeStyle }) {
    if (style === "tag") {
        return (
            <span
                className={`absolute top-2 left-2 z-10 rounded-sm border border-brand-primary bg-bg-surface/90 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-primary sm:top-3 sm:left-3 ${BADGE_HIDE}`}
            >
                NEW
            </span>
        );
    }
    if (style === "pill") {
        return (
            <span
                className={`absolute top-2 left-2 z-10 rounded-full bg-brand-primary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm sm:top-3 sm:left-3 ${BADGE_HIDE}`}
            >
                NEW
            </span>
        );
    }
    if (style === "block") {
        return (
            <span
                className={`absolute top-1 left-0 z-10 bg-text-primary px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-bg-surface ${BADGE_HIDE}`}
            >
                NEW
            </span>
        );
    }
    // corner: diagonal ribbon across the top-left corner of the photo
    return (
        <span
            className={`absolute top-0 left-0 z-10 size-16 overflow-hidden sm:size-20 ${BADGE_HIDE}`}
        >
            <span className="absolute top-3 -left-8 w-28 -rotate-45 bg-brand-primary py-0.5 text-center text-[10px] font-bold uppercase tracking-wider text-white shadow-sm sm:top-4 sm:-left-7 sm:py-1 sm:text-[11px]">
                NEW
            </span>
        </span>
    );
}

const BUTTON_SHAPE: Record<CardButtonShape, string> = {
    rounded: "rounded-xl sm:rounded-lg",
    pill: "rounded-full",
    square: "rounded-none",
};

function PurchaseButtons({
    added,
    onAddToCart,
    onBuyNow,
    compact = false,
    className = "",
    shape = "rounded",
}: {
    added: boolean;
    onAddToCart: () => void;
    onBuyNow: () => void;
    compact?: boolean;
    className?: string;
    shape?: CardButtonShape;
}) {
    // Phone: equal-width twins with short labels. Larger screens: keep denser compact/desktop sizing.
    const base =
        `group/btn relative inline-flex min-w-0 flex-1 items-center justify-center gap-1 overflow-hidden ${BUTTON_SHAPE[shape]} font-semibold whitespace-nowrap cursor-pointer transition-all duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface h-10 px-2 text-[12px] sm:h-9 sm:px-2.5 sm:text-[11.5px] md:gap-1.5`;

    return (
        <div className={`grid grid-cols-2 gap-1.5 sm:flex sm:gap-2 ${className}`}>
            <button
                type="button"
                aria-label={added ? "Added to cart" : "Add to cart"}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onAddToCart();
                }}
                className={`${base} border ${
                    added
                        ? "border-brand-primary bg-brand-primary/15 text-brand-primary"
                        : "border-brand-primary/55 bg-brand-primary/5 text-brand-primary hover:border-brand-primary hover:bg-brand-primary hover:text-white"
                }`}
            >
                <span className="shrink-0 transition-transform duration-150 group-hover/btn:-translate-y-px group-hover/btn:scale-110">
                    {added ? (
                        <CheckIcon size={compact ? 15 : 16} />
                    ) : (
                        <CartIcon size={compact ? 15 : 16} />
                    )}
                </span>
                <span className="truncate sm:hidden">{added ? "Added" : "Cart"}</span>
                <span className="hidden truncate sm:inline">
                    {added ? "Added" : "Add to Cart"}
                </span>
            </button>
            <button
                type="button"
                aria-label="Buy now"
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onBuyNow();
                }}
                className={`${base} bg-brand-primary text-white shadow-[0_8px_18px_-8px_var(--color-brand-primary)] hover:bg-brand-hover hover:shadow-[0_10px_24px_-8px_var(--color-brand-primary)]`}
            >
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-linear-to-r from-transparent via-white/30 to-transparent transition-[left] duration-500 ease-out group-hover/btn:left-[150%]"
                />
                <span className="shrink-0 transition-transform duration-150 group-hover/btn:scale-110">
                    <BoltIcon size={compact ? 15 : 16} />
                </span>
                <span className="truncate sm:hidden">Buy</span>
                <span className="hidden truncate sm:inline">Buy Now</span>
            </button>
        </div>
    );
}

function productDescription(product: ShopProduct) {
    return (
        product.shortDescription ??
        `${product.name} offers reliable performance and everyday value with a modern design for home, office, or entertainment use.`
    );
}

interface ShopProductCardProps {
    product: ShopProduct;
    viewMode: ShopViewMode;
    onQuickView: (product: ShopProduct) => void;
}

export default function ShopProductCard({
    product,
    viewMode,
    onQuickView,
}: ShopProductCardProps) {
    const router = useRouter();
    const dispatch = useAppDispatch();
    const tk = PRODUCT_CARD_TOKENS[useProductCardTheme()];
    const wishlist = useWishlist();
    const saved = wishlist.isWishlisted(product.id);
    const savingWishlist = wishlist.isPending(product.id);
    const wishlistLabel = saved ? "Remove from Wishlist" : "Add to Wishlist";
    const toggleWishlist = () => void wishlist.toggle(product.id);
    const [added, setAdded] = useState(false);
    const addedTimer = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (addedTimer.current) window.clearTimeout(addedTimer.current);
        };
    }, []);

    const handleAddToCart = () => {
        void dispatch(
            addCartItem({ productId: product.id, quantity: 1, product: cartSnapshot(product) }),
        );
        setAdded(true);
        if (addedTimer.current) window.clearTimeout(addedTimer.current);
        addedTimer.current = window.setTimeout(() => setAdded(false), 1600);
    };

    const handleBuyNow = async () => {
        const result = await dispatch(
            buyNow({ productId: product.id, quantity: 1, product: cartSnapshot(product) }),
        );
        if (result.meta.requestStatus === "fulfilled") router.push("/checkout");
    };

    const handleExpandProduct = () => {
        router.push(`/shop/${product.slug}`);
    };

    if (viewMode === "list") {
        return (
            <article className={`group relative flex flex-row gap-3 p-3 sm:gap-6 sm:p-5 transition-all duration-200 hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)] dark:hover:shadow-[0_8px_24px_rgba(0,0,0,0.35)] ${tk.surface} ${tk.radius.card}`}>
                {tk.accentBar ? (
                    <span aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-1 bg-brand-primary" />
                ) : null}
                <div className={`relative w-28 shrink-0 aspect-square sm:aspect-auto sm:h-52 sm:w-52 md:w-60 overflow-hidden ${tk.radius.well} ${tk.image}`}>
                    {product.isNew ? <NewBadge style={tk.badge} /> : null}
                    <Link
                        href={`/shop/${product.slug}`}
                        className="absolute inset-0"
                    >
                        <ProductThumb
                            src={product.image}
                            alt={product.alt}
                            sizes="(max-width: 640px) 112px, 240px"
                            className="p-2 sm:p-3 transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                        />
                    </Link>
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 py-0.5 sm:gap-2 sm:py-1">
                    <StarRating
                        rating={product.rating}
                        reviewCount={product.reviewCount}
                        size={13}
                        compact
                    />

                    <h3 className="m-0 text-sm font-semibold leading-snug text-text-primary sm:text-lg">
                        <Link
                            href={`/shop/${product.slug}`}
                            className="hover:text-brand-primary transition-colors line-clamp-2"
                        >
                            {product.name}
                        </Link>
                    </h3>

                    <ProductPrice
                        price={product.priceMin}
                        comparePrice={product.comparePrice}
                        size="md"
                        priceClassName="text-sm font-bold sm:text-base"
                    />

                    <p className="m-0 hidden max-w-2xl text-[13px] leading-relaxed text-text-secondary line-clamp-2 sm:block">
                        {productDescription(product)}
                    </p>

                    <p className="m-0 text-xs text-brand-primary sm:text-[13px]">
                        Available: {product.available}
                    </p>

                    <div className="flex flex-col gap-2 pt-1.5 sm:flex-row sm:items-center sm:gap-2 sm:pt-2">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <ActionButton
                                label={wishlistLabel}
                                pressed={saved}
                                disabled={savingWishlist}
                                onClick={toggleWishlist}
                            >
                                <HeartIcon filled={saved} />
                            </ActionButton>
                            <div className="hidden sm:contents">
                                <ActionButton label="Compare">
                                    <CompareIcon />
                                </ActionButton>
                            </div>
                            <ActionButton
                                label="Quick View"
                                onClick={() => onQuickView(product)}
                            >
                                <EyeIcon />
                            </ActionButton>
                            <div className="hidden sm:contents">
                                <ActionButton
                                    label="View Full Product"
                                    onClick={handleExpandProduct}
                                >
                                    <ExpandIcon />
                                </ActionButton>
                            </div>
                        </div>
                        <PurchaseButtons
                            added={added}
                            onAddToCart={handleAddToCart}
                            onBuyNow={handleBuyNow}
                            compact
                            shape={tk.button}
                            className="w-full sm:ml-1 sm:max-w-xs"
                        />
                    </div>
                </div>
            </article>
        );
    }

    const isCompact = viewMode === "grid4";
    const isWide = viewMode === "grid2";

    return (
        <article
            className={`group relative flex h-full flex-col ${tk.surface} ${tk.radius.card} ${
                isWide
                    ? "transition-[border-color,box-shadow] duration-300 sm:flex-row sm:items-stretch hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)] dark:hover:shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
                    : "[transition:border-color_200ms,box-shadow_200ms,transform_200ms_cubic-bezier(0.22,1,0.36,1),border-bottom-left-radius_0s_200ms,border-bottom-right-radius_0s_200ms,z-index_0s_200ms] [@media(hover:hover)]:hover:[transition:border-color_200ms,box-shadow_200ms,transform_200ms_cubic-bezier(0.22,1,0.36,1),border-bottom-left-radius_0s,border-bottom-right-radius_0s,z-index_0s] [@media(hover:hover)]:focus-within:[transition:border-color_200ms,box-shadow_200ms,transform_200ms_cubic-bezier(0.22,1,0.36,1),border-bottom-left-radius_0s,border-bottom-right-radius_0s,z-index_0s] after:pointer-events-auto after:absolute after:inset-x-0 after:top-full after:hidden after:h-2 after:content-[''] [@media(hover:hover)]:hover:after:block [@media(hover:hover)]:hover:z-30 [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:rounded-b-none [@media(hover:hover)]:hover:shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_28px_-12px_rgba(0,0,0,0.22)] dark:[@media(hover:hover)]:hover:shadow-[0_1px_2px_rgba(0,0,0,0.3),0_12px_28px_-12px_rgba(0,0,0,0.7)] [@media(hover:hover)]:focus-within:z-30 [@media(hover:hover)]:focus-within:-translate-y-1 [@media(hover:hover)]:focus-within:rounded-b-none [@media(hover:hover)]:focus-within:border-brand-primary motion-reduce:hover:translate-y-0"
            }`}
        >
            {tk.accentBar ? (
                <span aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-1 bg-brand-primary" />
            ) : null}
            <div
                className={`relative ${
                    isWide ? "w-full sm:w-[46%] shrink-0" : "w-full"
                }`}
            >
                <div
                    className={`relative overflow-hidden ${tk.image} ${
                        isWide
                            ? `aspect-4/3 sm:aspect-auto sm:min-h-56 sm:h-full ${tk.radius.wideImage}`
                            : `w-full aspect-square ${tk.radius.top}`
                    }`}
                >
                    {product.isNew ? <NewBadge style={tk.badge} /> : null}

                    <Link
                        href={`/shop/${product.slug}`}
                        className="absolute inset-0"
                    >
                        <ProductThumb
                            src={product.image}
                            alt={product.alt}
                            sizes={
                                viewMode === "grid4"
                                    ? "(max-width: 768px) 50vw, 25vw"
                                    : viewMode === "grid2"
                                      ? "(max-width: 768px) 100vw, 40vw"
                                      : "(max-width: 1280px) 50vw, 33vw"
                            }
                            className="p-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:transition-none"
                        />
                    </Link>
                </div>

                {saved && (
                    <span
                        aria-hidden="true"
                        className="absolute top-3 right-3 z-10 flex size-8 items-center justify-center rounded-full bg-brand-primary text-white shadow-sm transition-opacity duration-200 group-hover:opacity-0 group-focus-within:opacity-0 [@media(hover:none)]:hidden motion-reduce:transition-none"
                    >
                        <HeartIcon filled />
                    </span>
                )}
                <div className="absolute top-2 right-2 z-20 flex flex-col gap-1.5 opacity-0 translate-x-2 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:translate-x-0 group-focus-within:opacity-100 [@media(hover:none)]:translate-x-0 [@media(hover:none)]:opacity-100 motion-reduce:transition-none sm:top-3 sm:right-3 sm:gap-2">
                    <ActionButton
                        label={wishlistLabel}
                        tooltipSide="left"
                        pressed={saved}
                        disabled={savingWishlist}
                        onClick={toggleWishlist}
                    >
                        <HeartIcon filled={saved} />
                    </ActionButton>
                    {!isCompact ? (
                        <div className="hidden sm:contents">
                            <ActionButton label="Compare" tooltipSide="left">
                                <CompareIcon />
                            </ActionButton>
                        </div>
                    ) : null}
                    <div className="hidden sm:contents">
                        <ActionButton
                            label="Quick View"
                            tooltipSide="left"
                            onClick={() => onQuickView(product)}
                        >
                            <EyeIcon />
                        </ActionButton>
                        <ActionButton
                            label="View Full Product"
                            tooltipSide="left"
                            onClick={handleExpandProduct}
                        >
                            <ExpandIcon />
                        </ActionButton>
                    </div>
                    <div className="sm:hidden">
                        <ActionButton
                            label="Quick View"
                            tooltipSide="left"
                            onClick={() => onQuickView(product)}
                        >
                            <EyeIcon />
                        </ActionButton>
                    </div>
                </div>
            </div>

            <div
                className={`flex flex-1 flex-col ${
                    isWide
                        ? "justify-center px-4 py-4 gap-2 sm:px-5 sm:py-5"
                        : isCompact
                          ? "px-2.5 pt-2 pb-3 gap-1 sm:px-3 sm:pt-2.5 sm:pb-4"
                          : "px-3 pt-2.5 pb-3 gap-1 sm:px-4 sm:pt-3 sm:pb-5 sm:gap-1.5"
                } ${tk.center ? "items-center text-center" : ""}`}
            >
                <StarRating
                    rating={product.rating}
                    reviewCount={product.reviewCount}
                    size={isCompact ? 11 : 13}
                    compact
                    centered={tk.center}
                />

                <h3
                    className={`${tk.title} text-text-primary leading-snug line-clamp-2 m-0 ${
                        isWide
                            ? "text-[15px] sm:text-[17px]"
                            : isCompact
                              ? "text-xs sm:text-[13px]"
                              : "text-[13px] sm:text-[15px]"
                    }`}
                >
                    <Link
                        href={`/shop/${product.slug}`}
                        className="hover:text-brand-primary transition-colors"
                    >
                        {product.name}
                    </Link>
                </h3>

                {isWide && (
                    <p className="text-[13px] text-text-secondary leading-relaxed m-0 line-clamp-2">
                        {productDescription(product)}
                    </p>
                )}

                <p
                    className={`text-brand-primary m-0 ${isWide ? "" : "max-sm:hidden"} ${
                        isCompact ? "text-xs" : "text-[13px]"
                    }`}
                >
                    Available: {product.available}
                </p>

                <ProductPrice
                    price={product.priceMin}
                    comparePrice={product.comparePrice}
                    size={isCompact ? "xs" : "md"}
                    align={tk.center ? "center" : "start"}
                    className="mt-auto pt-1"
                    priceClassName={isWide ? "text-base sm:text-[17px]" : undefined}
                />

                {isWide && (
                    <PurchaseButtons
                        added={added}
                        onAddToCart={handleAddToCart}
                        onBuyNow={handleBuyNow}
                        compact
                        shape={tk.button}
                        className="mt-2 w-full max-w-xs"
                    />
                )}
            </div>

            {!isWide && (
                <div className={`absolute -inset-x-px top-full z-40 grid grid-rows-[0fr] invisible pointer-events-none ${tk.radius.panel} border border-t-0 border-border-default bg-bg-surface shadow-[0_16px_28px_-14px_rgba(0,0,0,0.25)] dark:shadow-[0_16px_28px_-14px_rgba(0,0,0,0.7)] transition-[grid-template-rows,visibility,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)]:group-hover:grid-rows-[1fr] [@media(hover:hover)]:group-hover:visible [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:border-brand-primary [@media(hover:hover)]:group-focus-within:grid-rows-[1fr] [@media(hover:hover)]:group-focus-within:visible [@media(hover:hover)]:group-focus-within:pointer-events-auto [@media(hover:hover)]:group-focus-within:border-brand-primary [@media(hover:none)]:static [@media(hover:none)]:mt-auto [@media(hover:none)]:grid-rows-[1fr] [@media(hover:none)]:visible [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:border-0 [@media(hover:none)]:shadow-none motion-reduce:transition-none`}>
                    <div className="min-h-0 overflow-hidden">
                        <div
                            className={`translate-y-1.5 opacity-0 transition-all duration-150 ease-out delay-0 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:duration-200 [@media(hover:hover)]:group-hover:delay-75 [@media(hover:hover)]:group-focus-within:translate-y-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100 motion-reduce:transition-none ${
                                isCompact ? "px-2 pb-3 sm:px-3 sm:pb-3" : "px-2.5 pb-3.5 sm:px-4 sm:pb-4"
                            }`}
                        >
                            <div
                                aria-hidden="true"
                                className={`h-px bg-border-default/70 ${
                                    isCompact ? "mb-2" : "mb-2 sm:mb-3"
                                }`}
                            />
                            <PurchaseButtons
                                added={added}
                                onAddToCart={handleAddToCart}
                                onBuyNow={handleBuyNow}
                                compact
                                shape={tk.button}
                            />
                        </div>
                    </div>
                </div>
            )}
        </article>
    );
}

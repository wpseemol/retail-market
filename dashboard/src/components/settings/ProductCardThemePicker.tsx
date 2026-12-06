import { Check, Smartphone, Star } from "lucide-react";
import {
    PRODUCT_CARD_THEME_OPTIONS,
    type ProductCardTheme,
} from "@/lib/productCardThemes";
import { formatPriceAs, type PriceFormat } from "@/lib/priceFormats";
import { cn } from "@/lib/utils";

type PreviewLook = {
    card: string;
    image: string;
    /** Classes for a flat badge; ignored when `corner` is set. */
    badge: string;
    corner?: boolean;
    center?: boolean;
    title: string;
    cartBtn: string;
    buyBtn: string;
    accentBar?: boolean;
};

const IMAGE_WELL =
    "bg-linear-to-br from-white to-zinc-100 dark:from-zinc-800 dark:to-zinc-900";

/** Mini copy of the storefront card styles (see `frontend/src/lib/productCardThemes.ts`). */
const LOOKS: Record<ProductCardTheme, PreviewLook> = {
    classic: {
        card: "rounded-lg border border-border bg-card",
        image: IMAGE_WELL,
        badge: "",
        corner: true,
        title: "font-medium",
        cartBtn:
            "rounded-lg border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-lg bg-primary text-primary-foreground",
    },
    minimal: {
        card: "rounded-none border border-border/60 bg-card",
        image: IMAGE_WELL,
        badge: "left-2 top-2 rounded-sm border border-primary bg-card/90 px-1.5 py-0.5 text-primary",
        title: "font-normal",
        cartBtn:
            "rounded-none border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-none bg-primary text-primary-foreground",
    },
    elevated: {
        card: "rounded-2xl border border-border/40 bg-card shadow-[0_10px_28px_-10px_rgba(0,0,0,0.35)]",
        image: IMAGE_WELL,
        badge: "left-2.5 top-2.5 rounded-full bg-primary px-2.5 py-0.5 text-primary-foreground",
        title: "font-semibold",
        cartBtn:
            "rounded-lg border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-lg bg-primary text-primary-foreground",
    },
    soft: {
        card: "rounded-3xl border border-primary/25 bg-primary/8",
        image: IMAGE_WELL,
        badge: "left-3 top-3 rounded-full bg-primary px-2.5 py-0.5 text-primary-foreground",
        center: true,
        title: "font-medium",
        cartBtn:
            "rounded-full border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-full bg-primary text-primary-foreground",
    },
    bold: {
        card: "rounded-none border border-foreground/70 bg-card",
        image: "bg-muted",
        badge: "left-0 top-1.5 bg-foreground px-2.5 py-1 tracking-widest text-background",
        title: "font-bold uppercase tracking-wide",
        cartBtn:
            "rounded-none border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-none bg-primary text-primary-foreground",
        accentBar: true,
    },
};

function ThemePreviewCard({
    theme,
    priceFormat,
}: {
    theme: ProductCardTheme;
    priceFormat: PriceFormat;
}) {
    const look = LOOKS[theme];
    return (
        <div
            aria-hidden="true"
            className={cn(
                "relative flex w-full flex-col overflow-hidden",
                look.card,
            )}
        >
            {look.accentBar ? (
                <span className="absolute inset-x-0 top-0 z-10 h-1 bg-primary" />
            ) : null}
            <div
                className={cn(
                    "relative flex aspect-5/4 items-center justify-center",
                    look.image,
                )}
            >
                {look.corner ? (
                    <span className="absolute left-0 top-0 z-10 size-14 overflow-hidden">
                        <span className="absolute -left-6 top-3 w-20 -rotate-45 bg-primary py-0.5 text-center text-[9px] font-bold uppercase tracking-wider text-primary-foreground shadow-sm">
                            New
                        </span>
                    </span>
                ) : (
                    <span
                        className={cn(
                            "absolute z-10 text-[9px] font-bold uppercase",
                            look.badge,
                        )}
                    >
                        New
                    </span>
                )}
                <span className="flex size-14 items-center justify-center rounded-full bg-foreground/5">
                    <Smartphone
                        className="size-7 text-muted-foreground/70"
                        strokeWidth={1.25}
                    />
                </span>
            </div>
            <div
                className={cn(
                    "flex flex-col gap-1.5 px-3 pb-3 pt-2.5",
                    look.center && "items-center text-center",
                )}
            >
                <span className="flex items-center gap-0.5 text-[#FF8A00]">
                    {[0, 1, 2, 3].map((i) => (
                        <Star
                            key={i}
                            className="size-3 fill-current"
                            strokeWidth={1.5}
                        />
                    ))}
                    <Star className="size-3" strokeWidth={1.5} />
                </span>
                <span
                    className={cn(
                        "line-clamp-1 text-[12px] leading-snug text-foreground",
                        look.title,
                    )}
                >
                    Apple iPhone 14 Pro Max
                </span>
                <span
                    className={cn(
                        "flex flex-wrap items-baseline gap-x-1.5 tabular-nums",
                        look.center && "justify-center",
                    )}
                >
                    <span className="text-[13px] font-semibold text-primary">
                        {formatPriceAs(119880, priceFormat)}
                    </span>
                    <del className="text-[10px] text-muted-foreground">
                        {formatPriceAs(131880, priceFormat)}
                    </del>
                    <span className="rounded-sm bg-destructive/10 px-1 text-[10px] font-semibold text-destructive">
                        -9%
                    </span>
                </span>
                <span className="mt-1 grid w-full grid-cols-2 gap-1.5 text-[10.5px] font-semibold">
                    <span
                        className={cn(
                            "flex h-7 items-center justify-center",
                            look.cartBtn,
                        )}
                    >
                        Add to Cart
                    </span>
                    <span
                        className={cn(
                            "flex h-7 items-center justify-center",
                            look.buyBtn,
                        )}
                    >
                        Buy Now
                    </span>
                </span>
            </div>
        </div>
    );
}

/** Radio-style grid of live theme previews. Fully controlled by the settings form. */
export function ProductCardThemePicker({
    value,
    onChange,
    disabled,
    priceFormat = "code",
}: {
    value: ProductCardTheme;
    onChange: (next: ProductCardTheme) => void;
    disabled?: boolean;
    /** Previews follow the price format chosen for product cards. */
    priceFormat?: PriceFormat;
}) {
    return (
        <div
            role="radiogroup"
            aria-label="Product card theme"
            className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]"
        >
            {PRODUCT_CARD_THEME_OPTIONS.map((option) => {
                const selected = option.value === value;
                return (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={disabled}
                        onClick={() => onChange(option.value)}
                        className={cn(
                            "group flex flex-col overflow-hidden rounded-xl border bg-card text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                            selected
                                ? "border-primary shadow-sm ring-2 ring-primary/25"
                                : "border-border hover:border-primary/50 hover:shadow-sm",
                        )}
                    >
                        <span className="relative block bg-muted/50 p-4">
                            <span className="mx-auto block max-w-54">
                                <ThemePreviewCard theme={option.value} priceFormat={priceFormat} />
                            </span>
                            <span
                                className={cn(
                                    "absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full border transition-colors",
                                    selected
                                        ? "border-primary bg-primary text-primary-foreground"
                                        : "border-border bg-card text-transparent group-hover:border-primary/50",
                                )}
                            >
                                <Check className="size-3" strokeWidth={3} />
                            </span>
                        </span>
                        <span className="flex flex-1 flex-col gap-1 border-t border-border/70 px-4 py-3">
                            <span className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-foreground">
                                    {option.label}
                                </span>
                                {selected ? (
                                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                                        Selected
                                    </span>
                                ) : null}
                            </span>
                            <span className="text-xs leading-relaxed text-muted-foreground">
                                {option.description}
                            </span>
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

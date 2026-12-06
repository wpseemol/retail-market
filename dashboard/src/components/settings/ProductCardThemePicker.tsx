import { Check, Smartphone, Star } from "lucide-react";
import {
    PRODUCT_CARD_THEME_OPTIONS,
    type ProductCardTheme,
} from "@/lib/productCardThemes";
import { cn } from "@/lib/utils";

type PreviewLook = {
    card: string;
    image: string;
    badge: string;
    corner?: boolean;
    center?: boolean;
    title: string;
    cartBtn: string;
    buyBtn: string;
    accentBar?: boolean;
};

/** Mini copy of the storefront card styles (see `frontend/src/lib/productCardThemes.ts`). */
const LOOKS: Record<ProductCardTheme, PreviewLook> = {
    classic: {
        card: "rounded-lg border border-border bg-card",
        image: "bg-white dark:bg-muted",
        badge: "",
        corner: true,
        title: "font-medium",
        cartBtn: "rounded-lg border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-lg bg-primary text-primary-foreground",
    },
    minimal: {
        card: "rounded-none border border-transparent bg-transparent",
        image: "bg-white dark:bg-muted",
        badge: "left-2 top-2 rounded-sm border border-primary bg-card/90 px-1.5 py-0.5 text-primary",
        title: "font-normal",
        cartBtn: "rounded-none border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-none bg-primary text-primary-foreground",
    },
    elevated: {
        card: "rounded-2xl border border-transparent bg-card shadow-[0_4px_18px_-6px_rgba(0,0,0,0.25)]",
        image: "bg-white dark:bg-muted",
        badge: "left-2 top-2 rounded-full bg-primary px-2.5 py-0.5 text-primary-foreground",
        title: "font-semibold",
        cartBtn: "rounded-lg border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-lg bg-primary text-primary-foreground",
    },
    soft: {
        card: "rounded-3xl border border-primary/20 bg-primary/5",
        image: "bg-white dark:bg-muted",
        badge: "left-2 top-2 rounded-full bg-primary px-2.5 py-0.5 text-primary-foreground",
        center: true,
        title: "font-medium",
        cartBtn: "rounded-full border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-full bg-primary text-primary-foreground",
    },
    bold: {
        card: "rounded-none border border-foreground bg-card",
        image: "bg-muted",
        badge: "left-0 top-1 bg-foreground px-2.5 py-1 tracking-widest text-background",
        title: "font-bold uppercase tracking-wide",
        cartBtn: "rounded-none border border-primary/50 bg-primary/5 text-primary",
        buyBtn: "rounded-none bg-primary text-primary-foreground",
        accentBar: true,
    },
};

function ThemePreviewCard({ theme }: { theme: ProductCardTheme }) {
    const look = LOOKS[theme];
    return (
        <div
            aria-hidden="true"
            className={cn("relative flex flex-col overflow-hidden text-[11px]", look.card)}
        >
            {look.accentBar ? (
                <span className="absolute inset-x-0 top-0 z-10 h-1 bg-primary" />
            ) : null}
            <div
                className={cn(
                    "relative flex aspect-5/3 items-center justify-center",
                    look.image,
                )}
            >
                {look.corner ? (
                    <span className="absolute left-0 top-0 z-10 size-12 overflow-hidden">
                        <span className="absolute -left-5 top-2 w-[4.5rem] -rotate-45 bg-primary py-px text-center text-[8px] font-bold uppercase tracking-wider text-primary-foreground">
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
                <Smartphone className="size-9 text-muted-foreground/50" strokeWidth={1.25} />
            </div>
            <div
                className={cn(
                    "flex flex-col gap-1 px-3 pb-3 pt-2",
                    look.center && "items-center text-center",
                )}
            >
                <span className="flex items-center gap-0.5 text-[#FF8A00]">
                    {[0, 1, 2, 3].map((i) => (
                        <Star key={i} className="size-2.5 fill-current" strokeWidth={1.5} />
                    ))}
                    <Star className="size-2.5" strokeWidth={1.5} />
                </span>
                <span className={cn("line-clamp-1 text-foreground", look.title)}>
                    Apple iPhone 14 Pro Max
                </span>
                <span className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                    <span className="font-semibold text-primary">BDT 119,880</span>
                    <del className="text-[9px] text-muted-foreground">BDT 131,880</del>
                    <span className="rounded-sm bg-destructive/10 px-1 text-[9px] font-semibold text-destructive">
                        -9%
                    </span>
                </span>
                <span className="mt-1 grid w-full grid-cols-2 gap-1.5 text-[10px] font-semibold">
                    <span className={cn("flex h-6 items-center justify-center", look.cartBtn)}>
                        Add to Cart
                    </span>
                    <span className={cn("flex h-6 items-center justify-center", look.buyBtn)}>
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
}: {
    value: ProductCardTheme;
    onChange: (next: ProductCardTheme) => void;
    disabled?: boolean;
}) {
    return (
        <div
            role="radiogroup"
            aria-label="Product card theme"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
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
                            "group relative flex flex-col gap-3 rounded-xl border bg-background p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                            selected
                                ? "border-primary ring-2 ring-primary/30"
                                : "border-border hover:border-primary/50",
                        )}
                    >
                        <ThemePreviewCard theme={option.value} />
                        <span className="flex items-start justify-between gap-2">
                            <span className="min-w-0">
                                <span className="block text-sm font-semibold text-foreground">
                                    {option.label}
                                </span>
                                <span className="mt-0.5 block text-xs text-muted-foreground">
                                    {option.description}
                                </span>
                            </span>
                            <span
                                className={cn(
                                    "flex size-5 shrink-0 items-center justify-center rounded-full border",
                                    selected
                                        ? "border-primary bg-primary text-primary-foreground"
                                        : "border-border text-transparent",
                                )}
                            >
                                <Check className="size-3" strokeWidth={3} />
                            </span>
                        </span>
                        {selected ? (
                            <span className="absolute right-5 top-5 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground shadow-sm">
                                Selected
                            </span>
                        ) : null}
                    </button>
                );
            })}
        </div>
    );
}

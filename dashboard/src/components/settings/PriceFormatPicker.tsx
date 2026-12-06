import { Check } from "lucide-react";
import {
    PREVIEW_AMOUNT,
    PRICE_FORMAT_OPTIONS,
    formatPriceAs,
    type PriceFormat,
} from "@/lib/priceFormats";
import { cn } from "@/lib/utils";

/**
 * Radio-style tiles showing the same amount in each of the four price formats.
 * Each tile previews a sale price with the original struck through.
 */
export function PriceFormatPicker({
    value,
    onChange,
    disabled,
    label,
    large,
}: {
    value: PriceFormat;
    onChange: (next: PriceFormat) => void;
    disabled?: boolean;
    label: string;
    /** Bigger price text, for the single product page preview. */
    large?: boolean;
}) {
    return (
        <div
            role="radiogroup"
            aria-label={label}
            className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]"
        >
            {PRICE_FORMAT_OPTIONS.map((option) => {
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
                            "group relative flex flex-col gap-2 rounded-xl border bg-card p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                            selected
                                ? "border-primary shadow-sm ring-2 ring-primary/25"
                                : "border-border hover:border-primary/50 hover:shadow-sm",
                        )}
                    >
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
                        <span className="text-xs font-medium text-muted-foreground">
                            {option.label}
                        </span>
                        <span className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                            <span
                                className={cn(
                                    "font-semibold text-primary",
                                    large ? "text-xl" : "text-sm",
                                )}
                            >
                                {formatPriceAs(PREVIEW_AMOUNT, option.value)}
                            </span>
                            <del className="text-[11px] text-muted-foreground">
                                {formatPriceAs(Math.round(PREVIEW_AMOUNT * 1.15), option.value)}
                            </del>
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

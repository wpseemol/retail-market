"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { SHOP_COLORS } from "./data";
import type { ShopFacetOption } from "./ShopPageContent";
import { formatPrice } from "@/lib/money";
import { categoryName } from "@/lib/categories";
import { useI18n } from "@/components/providers/LocaleProvider";

interface ShopSidebarProps {
    searchQuery: string;
    onSearchChange: (value: string) => void;
    priceMin: number;
    priceMax: number;
    priceRange: { min: number; max: number };
    /** True while new slider bounds are loading for changed filters. */
    priceRangeLoading?: boolean;
    onPriceChange: (min: number, max: number) => void;
    selectedColor: string | null;
    onColorChange: (colorId: string | null) => void;
    showColorFilter?: boolean;
    selectedCategory: string | null;
    onCategoryChange: (categoryId: string | null) => void;
    selectedBrands: string[];
    onBrandToggle: (brandId: string) => void;
    selectedTag: string | null;
    onTagChange: (tag: string | null) => void;
    categories: ShopFacetOption[];
    brands: ShopFacetOption[];
    tags: string[];
    categoriesVisible?: number;
    brandsVisible?: number;
    seeAllLabel?: string;
    showLessLabel?: string;
    /** Sheet drops the sticky column so the same filters can fill a phone panel. */
    variant?: "sidebar" | "sheet";
}

/** Matches `lg:top-28` (clears the sticky header). */
const STICKY_TOP = 112;
const STICKY_BOTTOM_GAP = 24;

function FilterTitle({ children }: { children: ReactNode }) {
    return (
        <h3 className="text-base font-semibold text-text-primary mb-3.5 tracking-tight">
            {children}
        </h3>
    );
}

/** Typing is kept as a draft and only applied on blur / Enter, so partial numbers aren't clamped mid-keystroke. */
function PriceInput({
    label,
    value,
    fallback,
    onCommit,
    ariaLabel,
}: {
    label: string;
    value: number;
    fallback: number;
    onCommit: (value: number) => void;
    ariaLabel: string;
}) {
    const [draft, setDraft] = useState(String(value));
    const [syncedValue, setSyncedValue] = useState(value);

    if (syncedValue !== value) {
        setSyncedValue(value);
        setDraft(String(value));
    }

    const commit = () => {
        const parsed = Number(draft);
        const valid = draft.trim() !== "" && Number.isFinite(parsed);
        onCommit(valid ? Math.round(parsed) : fallback);
        // A clamped result equal to the current value won't change `value`, so reset the draft here.
        setDraft(String(value));
    };

    return (
        <label className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg border border-border-default bg-bg-subtle px-3 py-1.5 transition-colors focus-within:border-brand-primary focus-within:bg-bg-surface focus-within:ring-2 focus-within:ring-brand-primary/15">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                {label}
            </span>
            <span className="flex items-center gap-1">
                <span className="text-[13px] text-text-secondary" aria-hidden="true">
                    ৳
                </span>
                <input
                    type="number"
                    inputMode="numeric"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={commit}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            commit();
                        }
                    }}
                    aria-label={ariaLabel}
                    className="w-full min-w-0 bg-transparent text-sm font-medium text-text-primary tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
            </span>
        </label>
    );
}

function priceStep(min: number, max: number) {
    const span = Math.max(1, max - min);
    if (span <= 100) return 1;
    if (span <= 1_000) return 10;
    if (span <= 10_000) return 50;
    if (span <= 100_000) return 100;
    return 500;
}

function FacetToggle({
    expanded,
    hiddenCount,
    seeAllLabel,
    showLessLabel,
    onToggle,
}: {
    expanded: boolean;
    hiddenCount: number;
    seeAllLabel: string;
    showLessLabel: string;
    onToggle: () => void;
}) {
    if (hiddenCount <= 0) return null;
    return (
        <button
            type="button"
            onClick={onToggle}
            className="mt-2 text-[13px] font-medium text-brand-primary hover:text-brand-hover cursor-pointer"
            aria-expanded={expanded}
        >
            {expanded ? showLessLabel : `${seeAllLabel} (${hiddenCount})`}
        </button>
    );
}

export default function ShopSidebar({
    searchQuery,
    onSearchChange,
    priceMin,
    priceMax,
    priceRange,
    priceRangeLoading = false,
    onPriceChange,
    selectedColor,
    onColorChange,
    showColorFilter = true,
    selectedCategory,
    onCategoryChange,
    selectedBrands,
    onBrandToggle,
    selectedTag,
    onTagChange,
    categories,
    brands,
    tags,
    categoriesVisible = 5,
    brandsVisible = 6,
    seeAllLabel = "See all",
    showLessLabel = "Show less",
    variant = "sidebar",
}: ShopSidebarProps) {
    const { locale, t } = useI18n();
    const copy = t.shopPage;
    const touch = variant === "sheet";
    const [categoriesExpanded, setCategoriesExpanded] = useState(false);
    const [brandsExpanded, setBrandsExpanded] = useState(false);
    const asideRef = useRef<HTMLElement>(null);

    // No inner scroll box (it hid Brands/Tags and trapped the wheel). A sidebar taller than the
    // viewport gets a negative sticky `top`, so it scrolls with the page and pins by its bottom.
    useEffect(() => {
        if (variant === "sheet") return;
        const aside = asideRef.current;
        if (!aside) return;
        const update = () => {
            const fitTop = window.innerHeight - aside.offsetHeight - STICKY_BOTTOM_GAP;
            aside.style.top = `${Math.min(STICKY_TOP, fitTop)}px`;
        };
        const observer = new ResizeObserver(update);
        observer.observe(aside);
        window.addEventListener("resize", update);
        return () => {
            observer.disconnect();
            window.removeEventListener("resize", update);
        };
    }, [variant]);

    const span = Math.max(1, priceRange.max - priceRange.min);
    const leftPercent = ((priceMin - priceRange.min) / span) * 100;
    const rightPercent = ((priceMax - priceRange.min) / span) * 100;
    const step = priceStep(priceRange.min, priceRange.max);
    /** Native thumbs travel from half a thumb in to half a thumb in, so offset the fill and bubbles to match. */
    const THUMB = 22;
    const thumbPos = (percent: number) =>
        `calc(${percent}% + ${(0.5 - percent / 100) * THUMB}px)`;
    const minGap = Math.max(step, 1);
    const isPriceFiltered =
        priceMin > priceRange.min || priceMax < priceRange.max;

    const catLimit = Math.max(1, categoriesVisible);
    const brandLimit = Math.max(1, brandsVisible);
    const visibleCategories = categoriesExpanded
        ? categories
        : categories.slice(0, catLimit);
    const visibleBrands = brandsExpanded ? brands : brands.slice(0, brandLimit);
    const hiddenCategoryCount = Math.max(0, categories.length - catLimit);
    const hiddenBrandCount = Math.max(0, brands.length - brandLimit);

    const handleMinChange = (value: number) => {
        const next = Math.min(value, priceMax - minGap);
        onPriceChange(Math.max(priceRange.min, next), priceMax);
    };

    const handleMaxChange = (value: number) => {
        const snapped = value > priceRange.max - step ? priceRange.max : value;
        const next = Math.max(snapped, priceMin + minGap);
        onPriceChange(priceMin, Math.min(priceRange.max, next));
    };

    return (
        <aside
            ref={asideRef}
            aria-label={copy.filters}
            className={
                touch
                    ? "flex flex-col gap-7"
                    : "hidden w-full shrink-0 flex-col gap-7 lg:flex lg:w-70 lg:sticky lg:top-28 lg:self-start xl:w-75"
            }
        >
            <section>
                <FilterTitle>{copy.search}</FilterTitle>
                <form
                    role="search"
                    onSubmit={(e) => e.preventDefault()}
                    className="flex items-center gap-2 border border-border-default rounded-md bg-bg-surface px-3 py-2.5 shadow-sm focus-within:border-brand-primary"
                >
                    <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder={copy.searchPlaceholder}
                        className={`w-full bg-transparent outline-none text-text-primary placeholder:text-text-secondary ${touch ? "min-h-11 text-base" : "text-sm"}`}
                        aria-label={copy.searchLabel}
                        autoComplete="off"
                    />
                    <Image
                        src="/icons/search.svg"
                        alt=""
                        width={16}
                        height={16}
                        aria-hidden="true"
                        className="opacity-60 shrink-0"
                    />
                </form>
            </section>

            <section>
                <div className="mb-3.5 flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-text-primary tracking-tight">
                        {copy.price}
                    </h3>
                    {isPriceFiltered ? (
                        <button
                            type="button"
                            onClick={() =>
                                onPriceChange(priceRange.min, priceRange.max)
                            }
                            className={`font-medium text-brand-primary hover:text-brand-hover cursor-pointer ${touch ? "min-h-11 px-2 text-sm" : "text-xs"}`}
                        >
                            {copy.resetPrice}
                        </button>
                    ) : null}
                </div>
                <div
                    aria-busy={priceRangeLoading}
                    className={`rounded-xl border border-border-default bg-bg-surface p-4 shadow-sm transition-opacity ${
                        priceRangeLoading ? "opacity-60" : ""
                    }`}
                >
                    <p className="m-0 text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                        Selected range
                    </p>
                    <p
                        className="m-0 mt-0.5 text-[15px] font-semibold text-text-primary tabular-nums"
                        aria-live="polite"
                    >
                        {formatPrice(priceMin)}{" "}
                        <span className="font-normal text-text-secondary">–</span>{" "}
                        {formatPrice(priceMax)}
                    </p>
                    <div className="group relative mt-6 flex h-8 items-center">
                        <div className="absolute inset-x-0 h-1 rounded-full bg-border-default" />
                        <div
                            className="pointer-events-none absolute h-1 rounded-full bg-gradient-to-r from-brand-primary to-brand-hover"
                            style={{
                                left: thumbPos(leftPercent),
                                right: `calc(${100 - rightPercent}% - ${(0.5 - rightPercent / 100) * THUMB}px)`,
                            }}
                        />
                        {[
                            { value: priceMin, percent: leftPercent },
                            { value: priceMax, percent: rightPercent },
                        ].map((bubble, index) => (
                            <span
                                key={index}
                                aria-hidden="true"
                                className="pointer-events-none absolute -top-5 z-40 -translate-x-1/2 whitespace-nowrap rounded-md bg-text-primary px-1.5 py-0.5 text-[11px] font-semibold text-bg-surface tabular-nums opacity-0 shadow-md transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100"
                                style={{ left: thumbPos(bubble.percent) }}
                            >
                                {formatPrice(bubble.value)}
                            </span>
                        ))}
                        <input
                            type="range"
                            min={priceRange.min}
                            max={priceRange.max}
                            step={step}
                            value={priceMin}
                            onChange={(e) =>
                                handleMinChange(Number(e.target.value))
                            }
                            aria-label="Minimum price"
                            className="shop-range absolute inset-x-0 w-full appearance-none bg-transparent z-10"
                            style={{
                                zIndex:
                                    priceMin > priceRange.max - span * 0.5
                                        ? 30
                                        : 20,
                            }}
                        />
                        <input
                            type="range"
                            min={priceRange.min}
                            max={priceRange.max}
                            step={step}
                            value={priceMax}
                            onChange={(e) =>
                                handleMaxChange(Number(e.target.value))
                            }
                            aria-label="Maximum price"
                            className="shop-range absolute inset-x-0 w-full appearance-none bg-transparent z-20"
                            style={{
                                zIndex:
                                    priceMax < priceRange.min + span * 0.5
                                        ? 30
                                        : 25,
                            }}
                        />
                    </div>
                    <div className="mb-4 mt-1 flex justify-between text-[11px] text-text-secondary tabular-nums">
                        <span>{formatPrice(priceRange.min)}</span>
                        <span>{formatPrice(priceRange.max)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <PriceInput
                            label={copy.minPrice}
                            value={priceMin}
                            fallback={priceRange.min}
                            onCommit={handleMinChange}
                            ariaLabel="Minimum price amount"
                        />
                        <span
                            className="h-px w-3 shrink-0 bg-border-default"
                            aria-hidden="true"
                        />
                        <PriceInput
                            label={copy.maxPrice}
                            value={priceMax}
                            fallback={priceRange.max}
                            onCommit={handleMaxChange}
                            ariaLabel="Maximum price amount"
                        />
                    </div>
                </div>
            </section>

            {showColorFilter ? (
                <section>
                    <FilterTitle>{copy.color}</FilterTitle>
                    <div className="flex flex-wrap gap-2.5">
                        {SHOP_COLORS.map((color) => {
                            const isActive = selectedColor === color.id;
                            return (
                                <button
                                    key={color.id}
                                    type="button"
                                    aria-label={`Filter by ${color.label}`}
                                    aria-pressed={isActive}
                                    onClick={() =>
                                        onColorChange(
                                            isActive ? null : color.id,
                                        )
                                    }
                                    className={`${touch ? "h-11 w-11" : "h-7 w-7"} rounded-full border-2 transition-transform hover:scale-110 cursor-pointer ${
                                        isActive
                                            ? "border-brand-primary ring-2 ring-brand-primary/30"
                                            : "border-transparent"
                                    }`}
                                    style={{ backgroundColor: color.value }}
                                />
                            );
                        })}
                    </div>
                </section>
            ) : null}

            <section>
                <FilterTitle>{copy.category}</FilterTitle>
                {categories.length === 0 ? (
                    <p className="text-[13px] text-text-secondary m-0">
                        {copy.noCategories}
                    </p>
                ) : (
                    <>
                        <ul className={`flex flex-col list-none m-0 p-0 ${touch ? "gap-1" : "gap-2.5"}`}>
                            {visibleCategories.map((category) => {
                                const isActive =
                                    selectedCategory === category.id;
                                return (
                                    <li key={category.id}>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                onCategoryChange(
                                                    isActive
                                                        ? null
                                                        : category.id,
                                                )
                                            }
                                            className={`w-full flex items-center justify-between text-sm transition-colors cursor-pointer text-left ${touch ? "min-h-11 py-1" : ""} ${
                                                isActive
                                                    ? "text-brand-primary font-medium"
                                                    : "text-text-secondary hover:text-brand-primary"
                                            }`}
                                        >
                                            <span>
                                                {categoryName(
                                                    {
                                                        name: category.label,
                                                        name_bn: category.label_bn,
                                                    },
                                                    locale,
                                                )}
                                            </span>
                                            <span className="text-text-secondary">
                                                ({category.count})
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        <FacetToggle
                            expanded={categoriesExpanded}
                            hiddenCount={hiddenCategoryCount}
                            seeAllLabel={seeAllLabel}
                            showLessLabel={showLessLabel}
                            onToggle={() => setCategoriesExpanded((v) => !v)}
                        />
                    </>
                )}
            </section>

            <section>
                <FilterTitle>{copy.brands}</FilterTitle>
                {brands.length === 0 ? (
                    <p className="text-[13px] text-text-secondary m-0">
                        {copy.noBrands}
                    </p>
                ) : (
                    <>
                        <ul className={`flex flex-col list-none m-0 p-0 ${touch ? "gap-1" : "gap-2.5"}`}>
                            {visibleBrands.map((brand) => {
                                const checked = selectedBrands.includes(
                                    brand.id,
                                );
                                return (
                                    <li key={brand.id}>
                                        <label className={`flex items-center gap-2.5 text-sm text-text-secondary hover:text-text-primary cursor-pointer ${touch ? "min-h-11" : ""}`}>
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() =>
                                                    onBrandToggle(brand.id)
                                                }
                                                className={`${touch ? "h-5 w-5" : "h-4 w-4"} rounded border-border-default accent-brand-primary cursor-pointer`}
                                            />
                                            <span className="flex-1">
                                                {(locale === "bn" &&
                                                    brand.label_bn?.trim()) ||
                                                    brand.label}
                                            </span>
                                            <span>({brand.count})</span>
                                        </label>
                                    </li>
                                );
                            })}
                        </ul>
                        <FacetToggle
                            expanded={brandsExpanded}
                            hiddenCount={hiddenBrandCount}
                            seeAllLabel={seeAllLabel}
                            showLessLabel={showLessLabel}
                            onToggle={() => setBrandsExpanded((v) => !v)}
                        />
                    </>
                )}
            </section>

            {tags.length > 0 ? (
                <section>
                    <FilterTitle>{copy.tags}</FilterTitle>
                    <div className="flex flex-wrap gap-2">
                        {tags.map((tag) => {
                            const isActive = selectedTag === tag;
                            return (
                                <button
                                    key={tag}
                                    type="button"
                                    onClick={() =>
                                        onTagChange(isActive ? null : tag)
                                    }
                                    className={`${touch ? "min-h-11 px-4 text-sm" : "px-3 py-1.5 text-xs"} rounded border transition-colors cursor-pointer ${
                                        isActive
                                            ? "bg-brand-primary border-brand-primary text-white"
                                            : "bg-bg-subtle border-border-default text-text-secondary hover:border-brand-primary hover:text-brand-primary"
                                    }`}
                                >
                                    {tag}
                                </button>
                            );
                        })}
                    </div>
                </section>
            ) : null}
        </aside>
    );
}

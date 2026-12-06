export type ShopViewMode = "grid4" | "grid3" | "grid2" | "list";

export type ShopSortOption =
    | "default"
    | "price-asc"
    | "price-desc"
    | "name-asc"
    | "rating-desc";

export interface ShopProduct {
    id: number;
    slug: string;
    name: string;
    image: string;
    alt: string;
    rating: number;
    reviewCount: number;
    priceMin: number;
    priceMax: number;
    /** Original price before an offer; only set when higher than `priceMin`. */
    comparePrice?: number | null;
    available: number;
    isNew?: boolean;
    category: string;
    brand: string;
    colors: string[];
    tags: string[];
    sku?: string;
    model?: string;
    /** Plain-text blurb for cards / hero summary (not HTML). */
    shortDescription?: string;
    /** TipTap HTML body for the description tab (sanitize before render). */
    description?: string;
    gallery?: string[];
    categoryLabels?: string[];
}

export type ProductTabId = "specification" | "description" | "qa" | "review";

export interface ProductSpecRow {
    label: string;
    value: string;
}

export interface ProductSpecSection {
    title: string;
    rows: ProductSpecRow[];
}

export interface ProductReview {
    id: number;
    author: string;
    rating: number;
    date: string;
    comment: string;
}

export interface ProductQuestion {
    id: number;
    question: string;
    answer: string;
    author: string;
    date: string;
}

export const VIEW_MODE_GRID_CLASS: Record<
    Exclude<ShopViewMode, "list">,
    string
> = {
    // From `md` up, the toolbar choice maps 1:1 to column count (4 / 3 / 2).
    grid4: "grid grid-cols-2 items-stretch md:grid-cols-4 gap-2.5 sm:gap-4",
    grid3: "grid grid-cols-2 items-stretch md:grid-cols-3 gap-2.5 sm:gap-5",
    grid2: "grid grid-cols-1 items-stretch md:grid-cols-2 gap-3 sm:gap-6",
};

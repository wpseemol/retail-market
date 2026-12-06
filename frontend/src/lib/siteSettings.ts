import { appKeyHeaders, publicApiUrl } from "@/lib/api";
import { siteConfig } from "@/config/site";
import { DEFAULT_PRICE_FORMAT, normalizePriceFormat, type PriceFormat } from "@/lib/money";
import { withCatalogCache } from "@/lib/rxdb/withCache";
import {
  DEFAULT_PRODUCT_CARD_THEME,
  normalizeProductCardTheme,
  type ProductCardTheme,
} from "@/lib/productCardThemes";

export type TrackerConfig = {
  enabled: boolean;
  id: string | null;
};

export type PublicNavItem = {
  id: string;
  label: string;
  href: string;
  external: boolean;
  position: number;
  children?: Array<{
    id: string;
    label: string;
    href: string;
    external: boolean;
    position: number;
  }>;
};

export type SeoPageKey = "home" | "shop" | "stores" | "brands";

export type SiteSeoSettings = {
  /** e.g. `%s | Niyenin`; null → `%s | {site_name}`. */
  title_template: string | null;
  noindex_site: boolean;
  google_site_verification: string | null;
  bing_site_verification: string | null;
  pages: Record<SeoPageKey, { title: string | null; description: string | null }>;
};

const EMPTY_SEO: SiteSeoSettings = {
  title_template: null,
  noindex_site: false,
  google_site_verification: null,
  bing_site_verification: null,
  pages: {
    home: { title: null, description: null },
    shop: { title: null, description: null },
    stores: { title: null, description: null },
    brands: { title: null, description: null },
  },
};

export type PublicSiteSettings = {
  site_name: string;
  site_title: string;
  site_description: string;
  keywords: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image: { path: string } | null;
  favicon: { path: string } | null;
  login_logo: { path: string } | null;
  /** Left-side photo on the storefront login and register screens. */
  login_image: { path: string } | null;
  twitter_title: string | null;
  twitter_description: string | null;
  twitter_handle: string | null;
  seo: SiteSeoSettings;
  shop: {
    default_view: "grid4" | "grid3" | "grid2" | "list";
    products_per_page: number;
    /** `pages` shows numbered pages. `infinite` loads the next page while scrolling. */
    pagination_mode: "pages" | "infinite";
    categories_visible: number;
    brands_visible: number;
    see_all_label: string;
    show_less_label: string;
    /** Product card look picked by the super admin (Settings → Shop). */
    card_theme: ProductCardTheme;
    /** Price look on product cards (Settings → Shop). */
    card_price_format: PriceFormat;
    /** Price look on the single product page (Settings → Shop). */
    page_price_format: PriceFormat;
  };
  chrome?: {
    topbar_email: string | null;
    topbar_phone: string | null;
    footer_blurb: string | null;
    footer_phone: string | null;
    footer_callout: string | null;
    social: {
      facebook: string | null;
      twitter: string | null;
      youtube: string | null;
      linkedin: string | null;
      instagram: string | null;
    };
    /** Social icon order chosen by the super admin. */
    social_order?: string[];
  };
  nav?: {
    header: PublicNavItem[];
    footer_find: PublicNavItem[];
    footer_care: PublicNavItem[];
    footer_sell: PublicNavItem[];
  };
  home_sections?: Array<{
    id: string;
    key: string;
    label: string;
    position: number;
    is_enabled: boolean;
  }>;
  analytics: {
    google_analytics: TrackerConfig;
    google_tag_manager: TrackerConfig;
    hotjar: TrackerConfig;
    plerdy: TrackerConfig;
  };
  pixels: {
    google_ads: TrackerConfig;
    tiktok: TrackerConfig;
    linkedin: TrackerConfig;
    twitter: TrackerConfig;
    meta: TrackerConfig;
  };
};

const FALLBACK: PublicSiteSettings = {
  site_name: siteConfig.name,
  site_title: siteConfig.title,
  site_description: siteConfig.description,
  keywords: siteConfig.keywords.join(", "),
  og_title: null,
  og_description: null,
  og_image: null,
  favicon: null,
  login_logo: null,
  login_image: null,
  twitter_title: null,
  twitter_description: null,
  twitter_handle: siteConfig.social.twitter,
  seo: EMPTY_SEO,
  shop: {
    default_view: "grid4",
    products_per_page: 12,
    pagination_mode: "pages",
    categories_visible: 5,
    brands_visible: 6,
    see_all_label: "See all",
    show_less_label: "Show less",
    card_theme: DEFAULT_PRODUCT_CARD_THEME,
    card_price_format: DEFAULT_PRICE_FORMAT,
    page_price_format: DEFAULT_PRICE_FORMAT,
  },
  analytics: {
    google_analytics: { enabled: false, id: null },
    google_tag_manager: { enabled: false, id: null },
    hotjar: { enabled: false, id: null },
    plerdy: { enabled: false, id: null },
  },
  pixels: {
    google_ads: { enabled: false, id: null },
    tiktok: { enabled: false, id: null },
    linkedin: { enabled: false, id: null },
    twitter: { enabled: false, id: null },
    meta: { enabled: false, id: null },
  },
};

const SHOP_VIEWS = ["grid4", "grid3", "grid2", "list"] as const;

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function normalizeShopSettings(
  shop: PublicSiteSettings["shop"] | undefined,
): PublicSiteSettings["shop"] {
  const view = shop?.default_view;
  return {
    default_view: SHOP_VIEWS.includes(view as (typeof SHOP_VIEWS)[number])
      ? (view as PublicSiteSettings["shop"]["default_view"])
      : "grid4",
    products_per_page: clampInt(shop?.products_per_page, 4, 48, 12),
    pagination_mode: shop?.pagination_mode === "infinite" ? "infinite" : "pages",
    categories_visible: clampInt(shop?.categories_visible, 1, 50, 5),
    brands_visible: clampInt(shop?.brands_visible, 1, 50, 6),
    see_all_label:
      typeof shop?.see_all_label === "string" && shop.see_all_label.trim()
        ? shop.see_all_label.trim().slice(0, 40)
        : "See all",
    show_less_label:
      typeof shop?.show_less_label === "string" && shop.show_less_label.trim()
        ? shop.show_less_label.trim().slice(0, 40)
        : "Show less",
    card_theme: normalizeProductCardTheme(shop?.card_theme),
    card_price_format: normalizePriceFormat(shop?.card_price_format),
    page_price_format: normalizePriceFormat(shop?.page_price_format),
  };
}

/** Fetch live site settings from the API (API + browser RxDB). Falls back to static config. */
export async function getSiteSettings(): Promise<PublicSiteSettings> {
  return withCatalogCache("site-settings", async () => {
    try {
      const res = await fetch(publicApiUrl("/api/site-settings"), {
        headers: appKeyHeaders(),
        next: { revalidate: 60, tags: ["site-settings"] },
      });
      if (!res.ok) return FALLBACK;
      const data = (await res.json()) as { settings?: PublicSiteSettings };
      if (!data.settings) return FALLBACK;
      return {
        ...data.settings,
        login_image: data.settings.login_image ?? null,
        seo: {
          ...EMPTY_SEO,
          ...data.settings.seo,
          pages: { ...EMPTY_SEO.pages, ...data.settings.seo?.pages },
        },
        shop: normalizeShopSettings(data.settings.shop),
      };
    } catch {
      return FALLBACK;
    }
  });
}

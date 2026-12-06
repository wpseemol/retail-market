import { appKeyHeaders, publicApiUrl } from "@/lib/api";
import { withCatalogCache } from "@/lib/rxdb/withCache";

export type HeroMedia = {
  path: string;
  alt_text?: string | null;
} | null;

export type HomeHeroBanner = {
  main: {
    eyebrow: string;
    headline: string;
    subtext: string | null;
    discount_percent: number | null;
    price_label: string | null;
    cta_label: string;
    cta_href: string;
    product_image: HeroMedia;
    bg_image: HeroMedia;
  };
  side: {
    badge_label: string | null;
    offer_percent: number | null;
    offer_label: string | null;
    headline: string;
    discount_percent: number | null;
    cta_label: string;
    cta_href: string;
    product_image: HeroMedia;
    bg_image: HeroMedia;
  };
  updated_at?: string;
};

/** One slide of the main hero slider (`hero_slider` home block). */
export type HeroSlide = {
  eyebrow: string;
  headline: string;
  subtext?: string | null;
  discount_percent: number | null;
  price_label?: string | null;
  cta_label: string;
  cta_href: string;
  bg_image: string;
  product_image: string;
  product_image_alt: string;
};

/** Animation between hero slides, chosen in the dashboard. Keep in sync with the API. */
export const HERO_SLIDER_TRANSITIONS = [
  "slide",
  "fade",
  "zoom",
  "slide_vertical",
] as const;
export type HeroSliderTransition = (typeof HERO_SLIDER_TRANSITIONS)[number];

export type HeroSliderContent = {
  autoplay_ms: number;
  transition?: HeroSliderTransition;
  transition_ms?: number;
  slides: HeroSlide[];
};

const FALLBACK_HERO_BG = "/images/hero_bg_06 1.png";
const FALLBACK_HERO_PRODUCT = "/images/camera.png";

/**
 * Slides to show in the main hero. Uses the CMS `hero_slider` block when it has valid
 * slides, otherwise falls back to the single legacy main banner (older API).
 */
export function resolveHeroSlides(
  slider: unknown,
  hero: HomeHeroBanner,
): {
  slides: HeroSlide[];
  autoplayMs: number;
  transition: HeroSliderTransition;
  transitionMs: number;
} {
  const raw = slider as Partial<HeroSliderContent> | null | undefined;
  const slides = Array.isArray(raw?.slides)
    ? raw.slides.filter(
        (s): s is HeroSlide =>
          !!s &&
          typeof s.headline === "string" &&
          s.headline.trim().length > 0 &&
          typeof s.product_image === "string" &&
          s.product_image.length > 0,
      )
    : [];
  const autoplay =
    typeof raw?.autoplay_ms === "number" && raw.autoplay_ms >= 2000
      ? raw.autoplay_ms
      : 5000;
  const transition: HeroSliderTransition = HERO_SLIDER_TRANSITIONS.includes(
    raw?.transition as HeroSliderTransition,
  )
    ? (raw?.transition as HeroSliderTransition)
    : "slide";
  const transitionMs =
    typeof raw?.transition_ms === "number"
      ? Math.min(1500, Math.max(300, raw.transition_ms))
      : 700;
  if (slides.length > 0) {
    return {
      autoplayMs: autoplay,
      transition,
      transitionMs,
      slides: slides.map((s) => ({
        ...s,
        bg_image: s.bg_image || FALLBACK_HERO_BG,
        product_image_alt: s.product_image_alt || s.headline,
      })),
    };
  }

  const main = hero.main;
  return {
    autoplayMs: autoplay,
    transition,
    transitionMs,
    slides: [
      {
        eyebrow: main.eyebrow,
        headline: main.headline,
        subtext: main.subtext,
        discount_percent: main.discount_percent,
        price_label: main.price_label,
        cta_label: main.cta_label,
        cta_href: main.cta_href,
        bg_image: main.bg_image?.path ?? FALLBACK_HERO_BG,
        product_image: main.product_image?.path ?? FALLBACK_HERO_PRODUCT,
        product_image_alt: main.product_image?.alt_text ?? main.headline,
      },
    ],
  };
}

/** Static fallbacks matching the original HeroBanner art. */
export const DEFAULT_HOME_HERO: HomeHeroBanner = {
  main: {
    eyebrow: "Widescreen 4k .......",
    headline: "DIGITAL SLR CAMERA HIGH DEFINITION",
    subtext: "Sumptuous, filling, and temptingly",
    discount_percent: 70,
    price_label: "৳18,099",
    cta_label: "SHOP NOW",
    cta_href: "/shop",
    product_image: null,
    bg_image: null,
  },
  side: {
    badge_label: "New",
    offer_percent: 25,
    offer_label: "offer",
    headline: "CLOUD CAM, SECURITY CAMERA",
    discount_percent: 70,
    cta_label: "SHOP NOW",
    cta_href: "/shop",
    product_image: null,
    bg_image: null,
  },
};

/** Fetch home hero for SSR (API + browser RxDB). */
export async function getHeroBanner(): Promise<HomeHeroBanner> {
  return withCatalogCache("home:hero", async () => {
    try {
      const res = await fetch(publicApiUrl("/api/home/hero"), {
        headers: appKeyHeaders(),
        next: { revalidate: 60, tags: ["home-hero"] },
      });
      if (!res.ok) return DEFAULT_HOME_HERO;
      const data = (await res.json()) as { hero?: HomeHeroBanner };
      if (!data.hero?.main?.headline || !data.hero?.side?.headline) {
        return DEFAULT_HOME_HERO;
      }
      return data.hero;
    } catch {
      return DEFAULT_HOME_HERO;
    }
  });
}

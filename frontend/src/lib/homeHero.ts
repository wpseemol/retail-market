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

/** How a slide's product image enters (4) and how its copy enters (3). Keep in sync with the API. */
export const HERO_SLIDER_IMAGE_ANIMATIONS = ["slide", "zoom", "rise", "fade"] as const;
export type HeroImageAnimation = (typeof HERO_SLIDER_IMAGE_ANIMATIONS)[number];
export const HERO_SLIDER_TEXT_ANIMATIONS = ["slide", "rise", "fade"] as const;
export type HeroTextAnimation = (typeof HERO_SLIDER_TEXT_ANIMATIONS)[number];
export type HeroCursorHotspot = "top_left" | "center";

/** Only plain path / URL characters may reach a CSS `url()`. Anything else falls back to the default. */
export function safeCursorImage(value: unknown): string {
  if (typeof value !== "string") return "";
  const v = value.trim();
  if (!v || v.length > 500) return "";
  return /^\/[A-Za-z0-9._~\-/%]+$/.test(v) || /^https?:\/\/[A-Za-z0-9._~\-/%:]+$/i.test(v)
    ? v
    : "";
}

export type HeroSliderContent = {
  autoplay_ms: number;
  transition?: HeroSliderTransition;
  transition_ms?: number;
  image_animation?: HeroImageAnimation;
  text_animation?: HeroTextAnimation;
  cursor_image?: string;
  cursor_hotspot?: HeroCursorHotspot;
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
  imageAnimation: HeroImageAnimation;
  textAnimation: HeroTextAnimation;
  cursorImage: string;
  cursorHotspot: HeroCursorHotspot;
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
  const imageAnimation: HeroImageAnimation =
    HERO_SLIDER_IMAGE_ANIMATIONS.includes(raw?.image_animation as HeroImageAnimation)
      ? (raw?.image_animation as HeroImageAnimation)
      : "slide";
  const textAnimation: HeroTextAnimation =
    HERO_SLIDER_TEXT_ANIMATIONS.includes(raw?.text_animation as HeroTextAnimation)
      ? (raw?.text_animation as HeroTextAnimation)
      : "slide";
  const cursorImage = safeCursorImage(raw?.cursor_image);
  const cursorHotspot: HeroCursorHotspot =
    raw?.cursor_hotspot === "center" ? "center" : "top_left";
  const common = {
    autoplayMs: autoplay,
    transition,
    transitionMs,
    imageAnimation,
    textAnimation,
    cursorImage,
    cursorHotspot,
  };
  if (slides.length > 0) {
    return {
      ...common,
      slides: slides.map((s) => ({
        ...s,
        bg_image: s.bg_image || FALLBACK_HERO_BG,
        product_image_alt: s.product_image_alt || s.headline,
      })),
    };
  }

  const main = hero.main;
  return {
    ...common,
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

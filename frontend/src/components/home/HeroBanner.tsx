import Link from "next/link";
import HeroMainSlider from "@/components/home/HeroMainSlider";
import { HeroBg, HeroProduct } from "@/components/home/HeroMedia";
import {
  getHeroBanner,
  resolveHeroSlides,
  type HomeHeroBanner,
} from "@/lib/homeHero";

/**
 * Home hero: main slider (CMS `hero_slider` block) + side promo card.
 * Without a valid slider block it shows the single legacy main banner.
 */
export default async function HeroBanner({
  data,
  slider,
}: {
  data?: HomeHeroBanner;
  slider?: unknown;
} = {}) {
  const hero = data ?? (await getHeroBanner());
  const { slides, autoplayMs, transition, transitionMs } = resolveHeroSlides(
    slider,
    hero,
  );
  const sideBg = hero.side.bg_image?.path ?? "/images/hero_bg_06 1.png";
  const sideProduct =
    hero.side.product_image?.path ?? "/images/img_57 1.png";
  const sideProductAlt =
    hero.side.product_image?.alt_text ?? hero.side.headline;

  return (
    <section
      aria-label="Featured Promotions"
      className="w-full py-6 bg-bg-base transition-colors duration-200"
    >
      <div className="container mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <HeroMainSlider
          slides={slides}
          autoplayMs={autoplayMs}
          transition={transition}
          transitionMs={transitionMs}
        />

        <aside className="lg:col-span-4 relative overflow-hidden rounded-2xl bg-bg-surface border border-border-default flex flex-col justify-between p-6 sm:p-8 min-h-90 sm:min-h-105">
          <div className="absolute inset-0 pointer-events-none opacity-40 dark:opacity-10 z-0">
            <HeroBg
              src={sideBg}
              sizes="(max-width: 1024px) 100vw, 33vw"
            />
          </div>

          {hero.side.offer_percent != null ? (
            <div
              className="absolute top-20 right-4 sm:top-24 sm:right-7 w-14 h-14 sm:w-18 sm:h-18 rounded-full bg-brand-primary text-white flex flex-col items-center justify-center text-center shadow-lg z-20"
              aria-label={`${hero.side.offer_percent} percent ${hero.side.offer_label ?? "offer"}`}
            >
              <span className="text-sm sm:text-lg font-black leading-none tracking-tight">
                {hero.side.offer_percent}%
              </span>
              {hero.side.offer_label ? (
                <span className="text-2.5 sm:text-sm font-semibold leading-tight">
                  {hero.side.offer_label}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="relative z-10 flex flex-col items-start pr-16 sm:pr-20">
            {hero.side.badge_label ? (
              <span className="bg-brand-primary text-white text-xs font-bold px-3 py-1 rounded mb-3.5 inline-block">
                {hero.side.badge_label}
              </span>
            ) : null}

            <h2 className="text-text-primary text-lg sm:text-xl font-bold uppercase leading-snug mb-2.5">
              {hero.side.headline}
            </h2>

            {hero.side.discount_percent != null ? (
              <div className="flex items-baseline text-brand-primary mb-5">
                <span className="flex flex-col text-2.5 font-bold uppercase leading-none mr-1.5 self-center">
                  <span>Up</span>
                  <span>To</span>
                </span>
                <span className="text-3xl sm:text-4xl font-black leading-none">
                  {hero.side.discount_percent}
                </span>
                <span className="text-sm font-bold ml-0.5">%</span>
              </div>
            ) : null}

            <Link
              href={hero.side.cta_href || "/shop"}
              className="inline-flex items-center gap-2 border-2 border-brand-primary text-brand-primary hover:bg-brand-primary hover:text-white text-xs sm:text-[13px] font-bold uppercase px-5 py-2 rounded-full transition-all duration-200 group bg-bg-surface"
            >
              <span>{hero.side.cta_label}</span>
              <span
                aria-hidden="true"
                className="transition-transform group-hover:translate-x-1"
              >
                &rarr;
              </span>
            </Link>
          </div>

          <div className="relative z-10 mt-4 w-full flex justify-center items-end">
            <div className="relative w-47.5 h-52.5 sm:w-55 sm:h-60">
              <HeroProduct
                src={sideProduct}
                alt={sideProductAlt}
                sizes="(max-width: 640px) 190px, 220px"
              />
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

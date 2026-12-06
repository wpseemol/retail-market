"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { HeroBg, HeroProduct } from "@/components/home/HeroMedia";
import type { HeroSlide } from "@/lib/homeHero";

const SWIPE_PX = 48;

/**
 * Main hero card as a crossfade slider. All slides share one grid cell, so the card is as
 * tall as the tallest slide and nothing jumps when the slide changes.
 * Slides come from Dashboard → Content → Home content → Hero slider.
 */
export default function HeroMainSlider({
  slides,
  autoplayMs,
}: {
  slides: HeroSlide[];
  autoplayMs: number;
}) {
  const count = slides.length;
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  // Bumped on manual navigation so autoplay restarts a full interval.
  const [tick, setTick] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const current = Math.min(active, count - 1);

  const goTo = useCallback(
    (index: number) => {
      setActive(((index % count) + count) % count);
      setTick((t) => t + 1);
    },
    [count],
  );

  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setActive((a) => (a + 1) % count), autoplayMs);
    return () => clearInterval(id);
  }, [count, paused, autoplayMs, tick]);

  return (
    <article
      className="lg:col-span-8 relative overflow-hidden rounded-2xl bg-bg-surface border border-border-default min-h-90 sm:min-h-105"
      aria-roledescription="carousel"
      aria-label="Featured promotions"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const start = touchStartX.current;
        touchStartX.current = null;
        const end = e.changedTouches[0]?.clientX;
        if (count < 2 || start == null || end == null) return;
        const delta = end - start;
        if (Math.abs(delta) >= SWIPE_PX) goTo(current + (delta < 0 ? 1 : -1));
      }}
    >
      <div className="absolute inset-0 pointer-events-none opacity-50 dark:opacity-10 z-0">
        {slides.map((slide, i) => (
          <div
            key={`bg-${i}`}
            className={`absolute inset-0 transition-opacity duration-700 ${
              i === current ? "opacity-100" : "opacity-0"
            }`}
          >
            <HeroBg
              src={slide.bg_image}
              sizes="(max-width: 1024px) 100vw, 66vw"
              priority={i === 0}
            />
          </div>
        ))}
      </div>

      <div
        className={`relative z-10 grid min-h-90 items-center p-6 sm:min-h-105 sm:p-12 lg:p-14 ${
          count > 1 ? "pb-12" : ""
        }`}
        aria-live={paused ? "polite" : "off"}
      >
        {slides.map((slide, i) => {
          const isActive = i === current;
          return (
            <div
              key={`slide-${i}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!isActive}
              inert={!isActive}
              className={`col-start-1 row-start-1 flex w-full flex-col items-center justify-between transition-opacity duration-500 md:flex-row ${
                isActive ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            >
              <div className="flex max-w-85 flex-col items-start sm:max-w-95">
                <div className="relative mb-3 w-full">
                  <span className="text-brand-primary text-[13px] sm:text-sm font-medium tracking-wide">
                    {slide.eyebrow}
                  </span>
                  <Image
                    src="/icons/hero_Polygon 1.svg"
                    alt=""
                    width={16}
                    height={16}
                    className="absolute right-0 -top-1"
                    aria-hidden="true"
                  />
                </div>

                {/* Promo slide copy is h2. The homepage H1 lives on `/` for SEO / AI crawlers. */}
                <h2 className="text-text-primary text-2xl sm:text-3xl lg:text-8 font-extrabold leading-[1.15] tracking-tight uppercase mb-3">
                  {slide.headline}
                </h2>

                {slide.subtext ? (
                  <p className="text-text-secondary text-xs sm:text-sm font-normal mb-5 leading-relaxed">
                    {slide.subtext}
                  </p>
                ) : null}

                <div className="flex items-center gap-6 mb-7">
                  {slide.discount_percent != null ? (
                    <div className="flex items-baseline text-brand-primary">
                      <span className="flex flex-col text-[11px] font-bold uppercase leading-none mr-1.5 self-center">
                        <span>Up</span>
                        <span>To</span>
                      </span>
                      <span className="text-4xl sm:text-5xl font-black leading-none">
                        {slide.discount_percent}
                      </span>
                      <span className="text-lg font-bold ml-0.5">%</span>
                    </div>
                  ) : null}
                  {slide.price_label ? (
                    <span className="text-brand-primary text-xl sm:text-2xl font-bold">
                      {slide.price_label}
                    </span>
                  ) : null}
                </div>

                <Link
                  href={slide.cta_href || "/shop"}
                  className="inline-flex items-center gap-3 bg-black dark:bg-white text-white dark:text-black hover:bg-brand-primary dark:hover:bg-brand-primary dark:hover:text-white text-xs sm:text-[13px] font-bold uppercase tracking-wider px-7 py-3.5 rounded-full transition-all duration-200 group shadow-sm"
                >
                  <span>{slide.cta_label}</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform group-hover:translate-x-1"
                  >
                    &rarr;
                  </span>
                </Link>
              </div>

              <div className="mt-8 flex w-full items-center justify-center md:mt-0 md:w-1/2">
                <div className="relative h-62.5 w-75 sm:h-77.5 sm:w-95 lg:h-87.5 lg:w-110">
                  <HeroProduct
                    src={slide.product_image}
                    alt={slide.product_image_alt || slide.headline}
                    sizes="(max-width: 640px) 300px, (max-width: 1024px) 380px, 440px"
                    priority={i === 0}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 ? (
        <>
          <div
            className="absolute bottom-3 left-6 z-20 flex items-center gap-1 sm:left-12 lg:left-14"
            role="tablist"
            aria-label="Choose slide"
          >
            {slides.map((slide, i) => (
              <button
                key={`dot-${i}`}
                type="button"
                role="tab"
                aria-selected={i === current}
                aria-label={`Show slide ${i + 1}: ${slide.headline}`}
                onClick={() => goTo(i)}
                className="group cursor-pointer p-1.5"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-300 ${
                    i === current
                      ? "w-6 bg-brand-primary"
                      : "w-2 bg-border-default group-hover:bg-text-secondary dark:bg-white/35 dark:group-hover:bg-white/60"
                  }`}
                />
              </button>
            ))}
          </div>
          <div className="absolute bottom-3 right-4 z-20 flex items-center gap-2 sm:right-6">
            <button
              type="button"
              onClick={() => goTo(current - 1)}
              aria-label="Previous slide"
              className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-border-default bg-bg-surface/90 text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => goTo(current + 1)}
              aria-label="Next slide"
              className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-border-default bg-bg-surface/90 text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </>
      ) : null}
    </article>
  );
}

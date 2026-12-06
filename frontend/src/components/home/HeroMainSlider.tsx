"use client";

import type React from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { HeroBg, HeroProduct } from "@/components/home/HeroMedia";
import type {
  HeroCursorCss,
  HeroImageAnimation,
  HeroSlide,
  HeroTextAnimation,
} from "@/lib/homeHero";

const SWIPE_PX = 48;
const CONTENT_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

type Dir = 1 | -1;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Entrance of one line of copy. `shift` moves along the slide direction. */
function textFrames(kind: HeroTextAnimation, shift: (px: number) => string): Keyframe[] {
  switch (kind) {
    case "rise":
      return [
        { opacity: 0, transform: "translate3d(0, 28px, 0)" },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ];
    case "fade":
      return [{ opacity: 0 }, { opacity: 1 }];
    default:
      return [
        { opacity: 0, transform: shift(36) },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ];
  }
}

/** Entrance of the product image. */
function imageFrames(kind: HeroImageAnimation, shift: (px: number) => string): Keyframe[] {
  switch (kind) {
    case "zoom":
      return [
        { opacity: 0, transform: "scale(0.78)" },
        { opacity: 1, transform: "scale(1)" },
      ];
    case "rise":
      return [
        { opacity: 0, transform: "translate3d(0, 64px, 0) scale(0.96)" },
        { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
      ];
    case "fade":
      return [
        { opacity: 0, transform: "scale(1.06)" },
        { opacity: 1, transform: "scale(1)" },
      ];
    default:
      return [
        { opacity: 0, transform: `${shift(96)} scale(0.9)` },
        { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
      ];
  }
}

/**
 * Main hero card, a simple multi-slide carousel.
 * - A change swaps the slide at once; the product image and the text then enter with their own
 *   animation and duration (chosen in the dashboard), and the background settles in.
 * - The active dot fills green over the autoplay time; its end moves to the next slide.
 *   Hover, keyboard focus and background tabs pause the fill and the timer together.
 * - Drag with the mouse, swipe on touch, or use the dots and arrows.
 * - The mouse cursor (built-in SVG or an uploaded icon) is set in the dashboard.
 * Slides are edited in Dashboard → Content → Home content → Hero slider.
 */
export default function HeroMainSlider({
  slides,
  autoplayMs,
  imageAnimation = "slide",
  imageMs = 820,
  textAnimation = "slide",
  textMs = 620,
  cursor,
}: {
  slides: HeroSlide[];
  autoplayMs: number;
  imageAnimation?: HeroImageAnimation;
  imageMs?: number;
  textAnimation?: HeroTextAnimation;
  textMs?: number;
  cursor?: HeroCursorCss;
}) {
  const count = slides.length;
  const [shown, setShown] = useState(0);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  // Bumped on every change so the progress fill restarts.
  const [tick, setTick] = useState(0);

  const shownRef = useRef(0);
  const dirRef = useRef<Dir>(1);
  const animatedFor = useRef(0);
  const layers = useRef<(HTMLDivElement | null)[]>([]);
  const partAnims = useRef<Animation[]>([]);
  const drag = useRef<number | null>(null);
  const suppressClick = useRef(false);

  const current = Math.min(shown, count - 1);

  const goTo = useCallback(
    (index: number, dir?: Dir) => {
      const target = ((index % count) + count) % count;
      const from = shownRef.current;
      if (target === from) return;
      for (const a of partAnims.current) a.cancel();
      partAnims.current = [];
      dirRef.current = dir ?? (target > from ? 1 : -1);
      shownRef.current = target;
      setShown(target);
      setTick((t) => t + 1);
    },
    [count],
  );

  // Run the entrance of the new slide before it is painted, so it never shows un-animated.
  useLayoutEffect(() => {
    if (animatedFor.current === tick) return;
    animatedFor.current = tick;
    if (tick === 0 || prefersReducedMotion()) return;
    const enterEl = layers.current[shown];
    if (!enterEl) return;

    const dir = dirRef.current;
    const shift = (px: number) => `translate3d(${dir * px}px, 0, 0)`;
    const parts: Animation[] = [];
    enterEl
      .querySelectorAll<HTMLElement>("[data-hero-part]")
      .forEach((el, i) => {
        parts.push(
          el.animate(textFrames(textAnimation, shift), {
            duration: textMs,
            delay: 80 + i * 90,
            easing: CONTENT_EASE,
            fill: "backwards",
          }),
        );
      });
    const productEl = enterEl.querySelector<HTMLElement>("[data-hero-product]");
    if (productEl) {
      parts.push(
        productEl.animate(imageFrames(imageAnimation, shift), {
          duration: imageMs,
          easing: CONTENT_EASE,
          fill: "backwards",
        }),
      );
    }
    const bgEl = enterEl.querySelector<HTMLElement>("[data-hero-bg]");
    if (bgEl) {
      parts.push(
        bgEl.animate(
          [
            { opacity: 0, transform: "scale(1.1)" },
            { opacity: 1, transform: "scale(1)" },
          ],
          { duration: 900, easing: "ease-out", fill: "backwards" },
        ),
      );
    }
    partAnims.current = parts;
    // Never leave copy hidden if animations stall in a throttled tab.
    const longest = Math.max(textMs + 80 + 5 * 90, imageMs, 900);
    const timer = setTimeout(() => {
      for (const a of parts) a.cancel();
    }, longest + 1500);
    return () => clearTimeout(timer);
  }, [tick, shown, textAnimation, textMs, imageAnimation, imageMs]);

  useEffect(() => {
    const onVisibility = () =>
      setTabHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const paused = hovering || focused || tabHidden;

  // Gentle idle float on the visible product only.
  const floats = useRef<Map<number, Animation>>(new Map());
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const map = floats.current;
    if (!map.has(current)) {
      const el = layers.current[current]?.querySelector<HTMLElement>(
        "[data-hero-float]",
      );
      if (el) {
        map.set(
          current,
          el.animate(
            [
              { transform: "translate3d(0, 0, 0)" },
              { transform: "translate3d(0, -8px, 0)" },
              { transform: "translate3d(0, 0, 0)" },
            ],
            { duration: 3600, iterations: Infinity, easing: "ease-in-out" },
          ),
        );
      }
    }
    for (const [i, anim] of map) {
      if (i !== current) {
        anim.cancel();
        map.delete(i);
      }
    }
  }, [current]);
  useEffect(() => {
    const map = floats.current;
    return () => {
      for (const a of map.values()) a.cancel();
      map.clear();
    };
  }, []);

  const multi = count > 1;
  const cursorStyle = cursor
    ? ({
        "--hero-cursor": cursor.normal,
        "--hero-cursor-active": cursor.active,
      } as React.CSSProperties)
    : undefined;

  return (
    <article
      className={`lg:col-span-8 relative flex flex-col overflow-hidden rounded-2xl bg-bg-surface border border-border-default min-h-90 sm:min-h-105 touch-pan-y select-none ${
        multi ? "hero-cursor" : ""
      }`}
      style={cursorStyle}
      aria-roledescription="carousel"
      aria-label="Featured promotions"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovering(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setHovering(false);
      }}
      onFocusCapture={(e) => {
        // Only keyboard focus pauses, so a clicked dot does not keep autoplay stopped.
        if (e.target instanceof HTMLElement && e.target.matches(":focus-visible")) {
          setFocused(true);
        }
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        drag.current = e.clientX;
        // A finger on the card also pauses autoplay until it lifts.
        if (e.pointerType !== "mouse") setHovering(true);
      }}
      onPointerUp={(e) => {
        const startX = drag.current;
        drag.current = null;
        if (e.pointerType !== "mouse") setHovering(false);
        if (!multi || startX == null) return;
        const delta = e.clientX - startX;
        if (Math.abs(delta) < SWIPE_PX) return;
        // The drag ends over a link or button: do not also click it.
        suppressClick.current = true;
        setTimeout(() => {
          suppressClick.current = false;
        }, 0);
        const dir: Dir = delta < 0 ? 1 : -1;
        goTo(shownRef.current + dir, dir);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setHovering(false);
      }}
      onClickCapture={(e) => {
        if (suppressClick.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      <div
        className="relative z-10 grid min-h-90 flex-1 sm:min-h-105"
        aria-live={paused ? "polite" : "off"}
      >
        {slides.map((slide, i) => {
          const isShown = i === current;
          return (
            <div
              key={`slide-${i}`}
              ref={(el) => {
                layers.current[i] = el;
              }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!isShown}
              inert={!isShown}
              style={{
                visibility: isShown ? "visible" : "hidden",
                zIndex: isShown ? 2 : 1,
              }}
              className={`relative col-start-1 row-start-1 flex items-center p-6 sm:p-12 lg:p-14 ${
                multi ? "pb-12" : ""
              }`}
            >
              <div className="absolute inset-0 pointer-events-none opacity-50 dark:opacity-10 z-0">
                <div data-hero-bg className="absolute inset-0">
                <HeroBg
                  src={slide.bg_image}
                  sizes="(max-width: 1024px) 100vw, 66vw"
                  priority={i === 0}
                  eager
                />
                </div>
              </div>

              <div className="relative z-10 flex w-full flex-col items-center justify-between md:flex-row">
                <div className="flex max-w-85 flex-col items-start sm:max-w-95">
                  <div data-hero-part className="relative mb-3 w-full">
                    <span className="text-brand-primary text-[13px] sm:text-sm font-medium tracking-wide">
                      {slide.eyebrow}
                    </span>
                    <Image
                      src="/icons/hero_Polygon 1.svg"
                      alt=""
                      width={16}
                      height={16}
                      draggable={false}
                      loading="eager"
                      className="absolute right-0 -top-1"
                      aria-hidden="true"
                    />
                  </div>

                  {/* Promo slide copy is h2. The homepage H1 lives on `/` for SEO / AI crawlers. */}
                  <h2 data-hero-part className="text-text-primary text-2xl sm:text-3xl lg:text-8 font-extrabold leading-[1.15] tracking-tight uppercase mb-3">
                    {slide.headline}
                  </h2>

                  {slide.subtext ? (
                    <p data-hero-part className="text-text-secondary text-xs sm:text-sm font-normal mb-5 leading-relaxed">
                      {slide.subtext}
                    </p>
                  ) : null}

                  <div data-hero-part className="flex items-center gap-6 mb-7">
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
                    data-hero-part
                    href={slide.cta_href || "/shop"}
                    draggable={false}
                    className="inline-flex cursor-pointer items-center gap-3 bg-black dark:bg-white text-white dark:text-black hover:bg-brand-primary dark:hover:bg-brand-primary dark:hover:text-white text-xs sm:text-[13px] font-bold uppercase tracking-wider px-7 py-3.5 rounded-full transition-all duration-200 group shadow-sm"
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
                  <div data-hero-product>
                    <div data-hero-float>
                      <div className="relative h-62.5 w-75 sm:h-77.5 sm:w-95 lg:h-87.5 lg:w-110">
                        <HeroProduct
                          src={slide.product_image}
                          alt={slide.product_image_alt || slide.headline}
                          sizes="(max-width: 640px) 300px, (max-width: 1024px) 380px, 440px"
                          priority={i === 0}
                          eager
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {multi ? (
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
                  className={`relative block h-2 overflow-hidden rounded-full transition-all duration-300 ${
                    i === current
                      ? "w-8 bg-border-default dark:bg-white/25"
                      : "w-2 bg-border-default group-hover:bg-text-secondary dark:bg-white/35 dark:group-hover:bg-white/60"
                  }`}
                >
                  {i === current ? (
                    <span
                      key={`progress-${tick}`}
                      data-hero-progress
                      className={paused ? "is-paused" : undefined}
                      style={
                        { "--hero-autoplay": `${autoplayMs}ms` } as React.CSSProperties
                      }
                      onAnimationEnd={() => goTo(shownRef.current + 1, 1)}
                    />
                  ) : null}
                </span>
              </button>
            ))}
          </div>
          <div className="absolute bottom-3 right-4 z-20 flex items-center gap-2 sm:right-6">
            <button
              type="button"
              onClick={() => goTo(current - 1, -1)}
              aria-label="Previous slide"
              className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-border-default bg-bg-surface/90 text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => goTo(current + 1, 1)}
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

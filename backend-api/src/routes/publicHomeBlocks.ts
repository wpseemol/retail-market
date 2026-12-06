import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import {
  DEFAULT_HOME_BLOCKS,
  HOME_BLOCK_KEYS,
  repairLegacyDealsOfDayContent,
  repairLegacyPromoSliderContent,
  type HomeBlockKey,
} from "../lib/homeBlocks.js";
import {
  CACHE_TTL_CATALOG_MS,
  cacheJsonGet,
} from "../lib/responseCache.js";
import {
  ensureHomeHeroBanner,
  toPublicHomeHero,
} from "./publicHome.js";
import type { Prisma } from "@prisma/client";

export const publicHomeBlocksRouter = Router();

function isHomeBlockKey(key: string): key is HomeBlockKey {
  return (HOME_BLOCK_KEYS as readonly string[]).includes(key);
}

async function heroSliderSeedFromLegacyHero(): Promise<Prisma.InputJsonValue | null> {
  const defaults = DEFAULT_HOME_BLOCKS.hero_slider as {
    autoplay_ms: number;
    image_animation: string;
    image_animation_ms: number;
    text_animation: string;
    text_animation_ms: number;
    cursor_style: string;
    cursor_size: string;
    cursor_image: string;
    cursor_hotspot: string;
    slides: Array<Record<string, string>>;
  };
  const base = defaults.slides[0]!;
  try {
    const { main } = toPublicHomeHero(await ensureHomeHeroBanner());
    return {
      autoplay_ms: defaults.autoplay_ms,
      image_animation: defaults.image_animation,
      image_animation_ms: defaults.image_animation_ms,
      text_animation: defaults.text_animation,
      text_animation_ms: defaults.text_animation_ms,
      cursor_style: defaults.cursor_style,
      cursor_size: defaults.cursor_size,
      cursor_image: defaults.cursor_image,
      cursor_hotspot: defaults.cursor_hotspot,
      slides: [
        {
          eyebrow: main.eyebrow.replace(/[\s.]+$/, "") || base.eyebrow,
          headline: main.headline,
          subtext: main.subtext ?? "",
          discount_percent: main.discount_percent,
          price_label: main.price_label ?? "",
          cta_label: main.cta_label,
          cta_href: main.cta_href.startsWith("/") ? main.cta_href : "/shop",
          bg_image: main.bg_image?.path ?? base.bg_image,
          product_image: main.product_image?.path ?? base.product_image,
          product_image_alt: main.product_image?.alt_text || main.headline,
        },
      ],
    };
  } catch {
    return null;
  }
}

export async function ensureHomeBlocks() {
  const existing = await prisma.homeBlockContent.findMany();
  const byKey = new Map(existing.map((r) => [r.key, r]));
  const missing = HOME_BLOCK_KEYS.filter((k) => !byKey.has(k));

  if (missing.length > 0) {
    // First run of the hero slider: carry over whatever the single main hero banner showed,
    // so existing copy, price and uploaded images become slide 1 instead of resetting.
    const heroSeed = missing.includes("hero_slider")
      ? await heroSliderSeedFromLegacyHero()
      : null;
    await prisma.homeBlockContent.createMany({
      data: missing.map((key) => ({
        key,
        content:
          key === "hero_slider" && heroSeed
            ? heroSeed
            : DEFAULT_HOME_BLOCKS[key],
      })),
    });
  }

  await repairLegacyPromoSliderContent();
  await repairLegacyDealsOfDayContent();

  const rows = await prisma.homeBlockContent.findMany({
    orderBy: { key: "asc" },
  });
  return rows;
}

export function toPublicBlocks(
  rows: Awaited<ReturnType<typeof ensureHomeBlocks>>,
) {
  const blocks: Record<string, unknown> = {};
  for (const row of rows) {
    blocks[row.key] =
      row.content ??
      (isHomeBlockKey(row.key) ? DEFAULT_HOME_BLOCKS[row.key] : {});
  }
  for (const key of HOME_BLOCK_KEYS) {
    if (!(key in blocks)) blocks[key] = DEFAULT_HOME_BLOCKS[key];
  }
  return blocks;
}

/** All home CMS blocks + hero — one round-trip for storefront SSR. */
publicHomeBlocksRouter.get(
  "/blocks",
  cacheJsonGet({ name: "home:blocks", ttlMs: CACHE_TTL_CATALOG_MS }),
  async (_req, res) => {
    const [rows, hero] = await Promise.all([
      ensureHomeBlocks(),
      ensureHomeHeroBanner(),
    ]);
    return res.json({
      blocks: toPublicBlocks(rows),
      hero: toPublicHomeHero(hero),
    });
  },
);

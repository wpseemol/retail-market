import { Router } from "express";
import { z } from "zod";
import { currentMediaDisk } from "../config/storage.config.js";
import {
  finalizeCategoryImageBuffer,
  finalizeCategoryImageUpload,
  CATEGORY_IMAGE_MAX_BYTES,
  PRODUCT_IMAGES_RELATIVE,
  sanitizeOriginalName,
} from "../lib/categoryImage.js";
import type { ImagePresetKey } from "../lib/imageOptimize.js";
import { deleteMediaFile, readMediaFile } from "../lib/storage/files.js";
import { composeSideProductImage } from "../lib/heroProductImage.js";
import { prisma } from "../lib/prisma.js";
import { revalidateFrontend } from "../lib/revalidate.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { categoryImageUpload, uploadBytes } from "../middleware/upload.js";
import {
  ensureHomeHeroBanner,
  toPublicHomeHero,
} from "./publicHome.js";
import {
  homeHeroImageSlotSchema,
  updateHomeHeroSchema,
  type HomeHeroImageSlot,
} from "../validators/homeHero.js";

export const dashboardHomeHeroRouter = Router();

/** Home hero CMS — super_admin + admin. */
dashboardHomeHeroRouter.use(requireAuth, requireRoles("super_admin", "admin"));

const HERO_MEDIA_INCLUDE = {
  main_product_image: true,
  main_bg_image: true,
  side_product_image: true,
  side_bg_image: true,
} as const;

const SLOT_PRESET: Record<HomeHeroImageSlot, ImagePresetKey> = {
  main_product: "heroMainProduct",
  main_bg: "heroMainBg",
  side_product: "heroSideProduct",
  side_bg: "heroSideBg",
};

const SLOT_FIELD: Record<
  HomeHeroImageSlot,
  {
    idField:
      | "main_product_image_id"
      | "main_bg_image_id"
      | "side_product_image_id"
      | "side_bg_image_id";
    relation:
      | "main_product_image"
      | "main_bg_image"
      | "side_product_image"
      | "side_bg_image";
    label: string;
  }
> = {
  main_product: {
    idField: "main_product_image_id",
    relation: "main_product_image",
    label: "Main product image",
  },
  main_bg: {
    idField: "main_bg_image_id",
    relation: "main_bg_image",
    label: "Main background image",
  },
  side_product: {
    idField: "side_product_image_id",
    relation: "side_product_image",
    label: "Side product image",
  },
  side_bg: {
    idField: "side_bg_image_id",
    relation: "side_bg_image",
    label: "Side background image",
  },
};

function toDashboardHero(
  row: Awaited<ReturnType<typeof ensureHomeHeroBanner>>,
) {
  const publicHero = toPublicHomeHero(row);
  return {
    ...publicHero,
    main_product_image_id: row.main_product_image_id?.toString() ?? null,
    main_bg_image_id: row.main_bg_image_id?.toString() ?? null,
    side_product_image_id: row.side_product_image_id?.toString() ?? null,
    side_bg_image_id: row.side_bg_image_id?.toString() ?? null,
  };
}

/** GET full hero for dashboard editor. */
dashboardHomeHeroRouter.get("/", async (_req, res) => {
  const row = await ensureHomeHeroBanner();
  return res.json({ hero: toDashboardHero(row) });
});

/** PATCH text / CTA / discount fields. */
dashboardHomeHeroRouter.patch("/", async (req, res) => {
  const parsed = updateHomeHeroSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: parsed.error.issues[0]?.message ?? "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const data = parsed.data;
  const row = await prisma.homeHeroBanner.update({
    where: { id: 1 },
    data: {
      ...(data.main_eyebrow !== undefined
        ? { main_eyebrow: data.main_eyebrow }
        : {}),
      ...(data.main_headline !== undefined
        ? { main_headline: data.main_headline }
        : {}),
      ...(data.main_subtext !== undefined
        ? { main_subtext: data.main_subtext }
        : {}),
      ...(data.main_discount_percent !== undefined
        ? { main_discount_percent: data.main_discount_percent }
        : {}),
      ...(data.main_price_label !== undefined
        ? { main_price_label: data.main_price_label }
        : {}),
      ...(data.main_cta_label !== undefined
        ? { main_cta_label: data.main_cta_label }
        : {}),
      ...(data.main_cta_href !== undefined
        ? { main_cta_href: data.main_cta_href }
        : {}),
      ...(data.side_badge_label !== undefined
        ? { side_badge_label: data.side_badge_label }
        : {}),
      ...(data.side_offer_percent !== undefined
        ? { side_offer_percent: data.side_offer_percent }
        : {}),
      ...(data.side_offer_label !== undefined
        ? { side_offer_label: data.side_offer_label }
        : {}),
      ...(data.side_headline !== undefined
        ? { side_headline: data.side_headline }
        : {}),
      ...(data.side_discount_percent !== undefined
        ? { side_discount_percent: data.side_discount_percent }
        : {}),
      ...(data.side_cta_label !== undefined
        ? { side_cta_label: data.side_cta_label }
        : {}),
      ...(data.side_cta_href !== undefined
        ? { side_cta_href: data.side_cta_href }
        : {}),
    },
    include: HERO_MEDIA_INCLUDE,
  });

  revalidateFrontend(["home", "site-settings"]);
  return res.json({
    message: "Home hero saved",
    hero: toDashboardHero(row),
  });
});

function heroImageUploadMiddleware(label: string, codePrefix: string) {
  return (
    req: import("express").Request,
    res: import("express").Response,
    next: import("express").NextFunction,
  ) => {
    categoryImageUpload.single("image")(req, res, (err) => {
      if (err) {
        const isTooLarge =
          err instanceof Error &&
          ("code" in err
            ? (err as { code?: string }).code === "LIMIT_FILE_SIZE"
            : /file too large|File too large/i.test(err.message));
        return res.status(400).json({
          message: isTooLarge
            ? `${label} must be ${Math.floor(CATEGORY_IMAGE_MAX_BYTES / (1024 * 1024))} MB or smaller`
            : err instanceof Error
              ? err.message
              : "Upload failed",
          code: isTooLarge ? `${codePrefix}_TOO_LARGE` : undefined,
        });
      }
      return next();
    });
  };
}

/** Upload / replace a hero image slot — max 1 MB, resized. */
dashboardHomeHeroRouter.post(
  "/images/:slot",
  (req, res, next) => {
    const slotParsed = homeHeroImageSlotSchema.safeParse(req.params.slot);
    if (!slotParsed.success) {
      return res.status(400).json({
        message:
          "Invalid image slot (main_product|main_bg|side_product|side_bg)",
      });
    }
    const meta = SLOT_FIELD[slotParsed.data];
    return heroImageUploadMiddleware(meta.label, "HERO")(req, res, next);
  },
  async (req, res) => {
    const slot = homeHeroImageSlotSchema.parse(req.params.slot);
    const meta = SLOT_FIELD[slot];
    const file = req.file;
    if (!file) {
      return res.status(400).json({
        message: `${meta.label} is required (field: image)`,
      });
    }

    const existing = await ensureHomeHeroBanner();
    const finalized = await finalizeCategoryImageUpload(
      uploadBytes(file),
      file.mimetype,
      SLOT_PRESET[slot],
    );
    if (!finalized.ok) {
      return res.status(400).json({
        message: finalized.message.replace(/^Category/i, meta.label),
        code: finalized.code?.replace(/^CATEGORY_/, "HERO_"),
      });
    }

    try {
      const media = await prisma.media.create({
        data: {
          user_id: req.auth!.userId,
          disk: currentMediaDisk(),
          file_name: finalized.fileName,
          original_name: sanitizeOriginalName(file.originalname),
          file_path: PRODUCT_IMAGES_RELATIVE,
          file_size: BigInt(finalized.size),
          mime_type: finalized.detected.mime,
          alt_text: meta.label.slice(0, 255),
          collection_name: "site_banners",
          is_public: true,
          mediable_type: "HomeHeroBanner",
          mediable_id: BigInt(1),
          sort_order: 0,
        },
      });

      const row = await prisma.homeHeroBanner.update({
        where: { id: 1 },
        data: { [meta.idField]: media.id },
        include: HERO_MEDIA_INCLUDE,
      });

      const previousMedia = existing[meta.relation];
      if (previousMedia && previousMedia.id !== media.id) {
        await deleteMediaFile(previousMedia.file_path, previousMedia.file_name);
        await prisma.media
          .delete({ where: { id: previousMedia.id } })
          .catch(() => undefined);
      }

      revalidateFrontend(["home", "site-settings"]);
      return res.json({
        message: `${meta.label} updated`,
        hero: toDashboardHero(row),
      });
    } catch (err) {
      await deleteMediaFile(PRODUCT_IMAGES_RELATIVE, finalized.fileName);
      throw err;
    }
  },
);

const fromProductSchema = z.object({
  product_id: z.string().trim().regex(/^\d{1,18}$/, "Invalid product"),
});

/** Source photos are capped before decoding (same ceiling as product uploads). */
const PRODUCT_SOURCE_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Use a catalog product's photo as the side-card product image.
 * The photo is fitted inside the preset box with a little breathing room and centred on a
 * transparent canvas of the exact preset size, then goes through the normal finalize
 * pipeline (size check, resize, re-encode). So it always sits well in the card.
 */
dashboardHomeHeroRouter.post("/images/side_product/from-product", async (req, res) => {
  const parsed = fromProductSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: parsed.error.issues[0]?.message ?? "Validation failed",
    });
  }

  const product = await prisma.product.findUnique({
    where: { id: BigInt(parsed.data.product_id) },
    select: { name: true, thumbnail: true },
  });
  if (!product) return res.status(404).json({ message: "Product not found" });
  const thumb = product.thumbnail;
  if (!thumb) {
    return res.status(400).json({
      message: "This product has no image yet. Upload one on the product first.",
      code: "PRODUCT_HAS_NO_IMAGE",
    });
  }

  const source = await readMediaFile(
    thumb.file_path,
    thumb.file_name,
    PRODUCT_SOURCE_MAX_BYTES,
    thumb.disk,
  );
  if (!source) {
    return res.status(422).json({
      message: "The product image could not be read. Upload it again on the product.",
      code: "PRODUCT_IMAGE_UNREADABLE",
    });
  }

  let composed: Buffer;
  try {
    composed = await composeSideProductImage(source);
  } catch {
    return res.status(422).json({
      message: "The product image could not be processed.",
      code: "PRODUCT_IMAGE_UNREADABLE",
    });
  }

  const finalized = await finalizeCategoryImageBuffer(
    composed,
    "image/webp",
    SLOT_PRESET.side_product,
  );
  if (!finalized.ok) {
    return res.status(400).json({
      message: finalized.message.replace(/^Category/i, "Side product image"),
      code: finalized.code?.replace(/^CATEGORY_/, "HERO_"),
    });
  }

  const meta = SLOT_FIELD.side_product;
  const existing = await ensureHomeHeroBanner();
  try {
    const media = await prisma.media.create({
      data: {
        user_id: req.auth!.userId,
        disk: currentMediaDisk(),
        file_name: finalized.fileName,
        original_name: sanitizeOriginalName(`${product.name}.webp`),
        file_path: PRODUCT_IMAGES_RELATIVE,
        file_size: BigInt(finalized.size),
        mime_type: finalized.detected.mime,
        alt_text: product.name.slice(0, 255),
        collection_name: "site_banners",
        is_public: true,
        mediable_type: "HomeHeroBanner",
        mediable_id: BigInt(1),
        sort_order: 0,
      },
    });
    const row = await prisma.homeHeroBanner.update({
      where: { id: 1 },
      data: { [meta.idField]: media.id },
      include: HERO_MEDIA_INCLUDE,
    });
    const previousMedia = existing[meta.relation];
    if (previousMedia && previousMedia.id !== media.id) {
      await deleteMediaFile(previousMedia.file_path, previousMedia.file_name);
      await prisma.media.delete({ where: { id: previousMedia.id } }).catch(() => undefined);
    }
    revalidateFrontend(["home", "site-settings"]);
    return res.json({
      message: `Side product image set from “${product.name}”`,
      hero: toDashboardHero(row),
    });
  } catch (err) {
    await deleteMediaFile(PRODUCT_IMAGES_RELATIVE, finalized.fileName);
    throw err;
  }
});

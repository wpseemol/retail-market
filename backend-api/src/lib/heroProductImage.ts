import sharp from "sharp";
import { IMAGE_PRESETS } from "./imageOptimize.js";

const MAX_INPUT_PIXELS = 50_000_000;

/**
 * Turns a catalog product photo into the side-card product image: fitted inside the preset
 * box with a little breathing room and centred on a transparent canvas of the exact preset
 * size (so it passes the same shape / size check as an upload and sits well in the card).
 */
export async function composeSideProductImage(source: Buffer): Promise<Buffer> {
  const { width, height } = IMAGE_PRESETS.heroSideProduct;
  const inner = await sharp(source, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({
      width: Math.round(width * 0.92),
      height: Math.round(height * 0.92),
      fit: "inside",
    })
    .toBuffer();
  return sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: inner, gravity: "centre" }])
    .webp({ quality: 95, alphaQuality: 100 })
    .toBuffer();
}

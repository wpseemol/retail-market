import { PrismaClient } from "@prisma/client";
import { homeBlockContentSchemas } from "./src/validators/homeBlocks.js";
const prisma = new PrismaClient();
const mode = process.argv[2];
const row = await prisma.homeBlockContent.findUnique({ where: { key: "hero_slider" } });
const c: any = row?.content;
const s1 = c.slides[0];
const parse = (x: any) => { const r = homeBlockContentSchemas.hero_slider.safeParse(x); if (!r.success) throw new Error(JSON.stringify(r.error.issues)); return r.data; };
if (mode === "two") {
  const s2 = { ...s1, eyebrow: "New arrival", headline: "WIRELESS HEADPHONES", product_image: "/images/img_57 1.png", discount_percent: 40, price_label: "৳9,999" };
  const data = parse({ ...c, slides: [s1, s2], autoplay_ms: 4000, image_animation: "rise", image_animation_ms: 1000, text_animation: "fade", text_animation_ms: 500, cursor_style: "ring", cursor_size: "big" });
  console.log(Object.keys(data));
  await prisma.homeBlockContent.update({ where: { key: "hero_slider" }, data: { content: data as any } });
} else {
  const data = parse({ autoplay_ms: 5000, slides: [s1] });
  console.log(JSON.stringify({ ...data, slides: "…" }));
  await prisma.homeBlockContent.update({ where: { key: "hero_slider" }, data: { content: data as any } });
}
await prisma.$disconnect();

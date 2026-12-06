import { useCallback } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  HERO_SLIDER_CURSOR_HOTSPOT_OPTIONS,
  HERO_SLIDER_CURSOR_HOTSPOTS,
  HERO_SLIDER_IMAGE_ANIMATIONS,
  HERO_SLIDER_IMAGE_ANIMATION_OPTIONS,
  HERO_SLIDER_TEXT_ANIMATIONS,
  HERO_SLIDER_TEXT_ANIMATION_OPTIONS,
  HERO_SLIDER_TRANSITIONS,
  HERO_SLIDER_TRANSITION_OPTIONS,
  heroSliderFormSchema,
  type HeroSliderFormValues,
} from "@/lib/validators/homeBlocks";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EditorCard,
  StickyEditorActions,
  WhereItShows,
} from "@/components/settings/home/HomeEditorChrome";
import { HomeImageField } from "@/components/settings/home/HomeImageField";
import { PromoProductLinkField } from "@/components/settings/home/PromoProductLinkField";
import { useBlockFormLifecycle } from "@/components/settings/home/blockApi";
import { useConfirm } from "@/components/providers/ConfirmProvider";

type Props = {
  token: string;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
};

const BLOCK_KEY = "hero_slider";
const MAX_SLIDES = 8;
const DEFAULT_AUTOPLAY_MS = 5000;
const DEFAULT_TRANSITION_MS = 700;

type HeroSlideValues = HeroSliderFormValues["slides"][number];

const EMPTY_SLIDE: HeroSlideValues = {
  eyebrow: "New arrival",
  headline: "New slide headline",
  subtext: "",
  discount_percent: null,
  price_label: "",
  cta_label: "SHOP NOW",
  cta_href: "/shop",
  bg_image: "/images/hero_bg_06 1.png",
  product_image: "/images/camera.png",
  product_image_alt: "Product",
};

/** Value from saved content if it is one of the allowed options, else the fallback. */
function pick<T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function toSlideValues(raw: unknown): HeroSlideValues {
  const s = (raw ?? {}) as Record<string, unknown>;
  const str = (v: unknown, fallback = "") =>
    typeof v === "string" ? v : fallback;
  return {
    eyebrow: str(s.eyebrow),
    headline: str(s.headline),
    subtext: str(s.subtext),
    discount_percent:
      typeof s.discount_percent === "number" ? s.discount_percent : null,
    price_label: str(s.price_label),
    cta_label: str(s.cta_label, "SHOP NOW"),
    cta_href: str(s.cta_href, "/shop"),
    bg_image: str(s.bg_image, EMPTY_SLIDE.bg_image),
    product_image: str(s.product_image, EMPTY_SLIDE.product_image),
    product_image_alt: str(s.product_image_alt),
  };
}

/**
 * Main home hero slides (admin + super admin). Each slide has its own copy, price in Taka,
 * button, storefront/product link, product image and background image.
 */
export function HeroSliderEditor({ token, onError, onSuccess }: Props) {
  const confirm = useConfirm();
  const form = useForm<HeroSliderFormValues>({
    resolver: zodResolver(heroSliderFormSchema),
    defaultValues: {
      autoplay_ms: DEFAULT_AUTOPLAY_MS,
      transition: "slide",
      transition_ms: DEFAULT_TRANSITION_MS,
      image_animation: "slide",
      text_animation: "slide",
      cursor_image: "",
      cursor_hotspot: "top_left",
      slides: [],
    },
  });
  const { fields, append, remove, move } = useFieldArray({
    control: form.control,
    name: "slides",
  });

  const resetForm = useCallback(
    (content: Record<string, unknown>) => {
      form.reset({
        autoplay_ms: Number(content.autoplay_ms) || DEFAULT_AUTOPLAY_MS,
        transition: HERO_SLIDER_TRANSITIONS.includes(
          content.transition as (typeof HERO_SLIDER_TRANSITIONS)[number],
        )
          ? (content.transition as (typeof HERO_SLIDER_TRANSITIONS)[number])
          : "slide",
        transition_ms: Number(content.transition_ms) || DEFAULT_TRANSITION_MS,
        image_animation: pick(
          HERO_SLIDER_IMAGE_ANIMATIONS,
          content.image_animation,
          "slide",
        ),
        text_animation: pick(
          HERO_SLIDER_TEXT_ANIMATIONS,
          content.text_animation,
          "slide",
        ),
        cursor_image:
          typeof content.cursor_image === "string" ? content.cursor_image : "",
        cursor_hotspot: pick(
          HERO_SLIDER_CURSOR_HOTSPOTS,
          content.cursor_hotspot,
          "top_left",
        ),
        slides: Array.isArray(content.slides)
          ? content.slides.map(toSlideValues)
          : [],
      });
    },
    [form],
  );

  const { loading, persist, reset } = useBlockFormLifecycle(
    token,
    BLOCK_KEY,
    onError,
    onSuccess,
    resetForm,
  );

  async function onRemoveSlide(index: number) {
    if (fields.length <= 1) {
      onError("Keep at least one slide");
      return;
    }
    const title =
      form.getValues(`slides.${index}.headline`) || `Slide ${index + 1}`;
    const ok = await confirm({
      title: `Remove “${title}”?`,
      description:
        "This slide is removed from the form. It disappears from the storefront once you save, and it cannot be undone after saving.",
      confirmLabel: "Remove slide",
    });
    if (!ok) return;
    remove(index);
  }

  async function onUseDefaultCursor() {
    const ok = await confirm({
      title: "Use the default cursor?",
      description:
        "The custom cursor icon is removed from the form. The storefront switches back to the green triangle once you save.",
      confirmLabel: "Use default",
      tone: "warning",
    });
    if (!ok) return;
    form.setValue("cursor_image", "", { shouldDirty: true, shouldValidate: true });
  }

  async function onResetSlides() {
    const ok = await confirm({
      title: "Reset the hero slider?",
      description:
        "All slides are replaced by the single default camera slide and published right away. This cannot be undone.",
      confirmLabel: "Reset slider",
    });
    if (!ok) return;
    await reset();
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading hero slider…</p>;
  }

  const submitting = form.formState.isSubmitting;

  return (
    <div className="space-y-4">
      <WhereItShows
        type="Slider"
        where="Top of the home page — large left banner (the side card stays separate)"
        description="Up to 8 slides. Each has a headline, price in Taka, button, product link, product image and background."
      />
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((v) => void persist(v))}
          className="space-y-4"
          noValidate
        >
          <EditorCard
            title="Slider settings"
            hint="One slide shows no controls. Two or more get dots, arrows, drag/swipe and autoplay. Autoplay stops while the mouse is over the slider and starts again when it leaves."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="transition"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Animation</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={submitting}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Choose animation" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {HERO_SLIDER_TRANSITION_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {HERO_SLIDER_TRANSITION_OPTIONS.find(
                        (o) => o.value === field.value,
                      )?.description}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="transition_ms"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Animation speed (ms)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={300}
                        max={1500}
                        step={50}
                        value={field.value}
                        onChange={(e) =>
                          field.onChange(
                            Number(e.target.value) || DEFAULT_TRANSITION_MS,
                          )
                        }
                        onBlur={field.onBlur}
                        name={field.name}
                        ref={field.ref}
                      />
                    </FormControl>
                    <FormDescription>
                      300–1500. Lower is faster; 600–800 feels smooth.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="autoplay_ms"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Autoplay (ms)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={2000}
                        max={20000}
                        value={field.value}
                        onChange={(e) =>
                          field.onChange(
                            Number(e.target.value) || DEFAULT_AUTOPLAY_MS,
                          )
                        }
                        onBlur={field.onBlur}
                        name={field.name}
                        ref={field.ref}
                      />
                    </FormControl>
                    <FormDescription>
                      2000–20000 ms between slides.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </EditorCard>

          <EditorCard
            title="Slide motion"
            hint="Each slide's product image and its text enter with their own animation, after the slide itself moves in."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="image_animation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Image animation</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={submitting}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Choose animation" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {HERO_SLIDER_IMAGE_ANIMATION_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {HERO_SLIDER_IMAGE_ANIMATION_OPTIONS.find(
                        (o) => o.value === field.value,
                      )?.description}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="text_animation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Text animation</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={submitting}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Choose animation" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {HERO_SLIDER_TEXT_ANIMATION_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {HERO_SLIDER_TEXT_ANIMATION_OPTIONS.find(
                        (o) => o.value === field.value,
                      )?.description}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </EditorCard>

          <EditorCard
            title="Mouse cursor"
            hint="The icon shown while the mouse is over the slider. Leave it empty to keep the built-in green triangle."
          >
            <div className="grid gap-3 lg:grid-cols-2">
              <FormField
                control={form.control}
                name="cursor_image"
                render={({ field: f }) => (
                  <FormItem>
                    <FormControl>
                      <HomeImageField
                        label="Cursor icon"
                        description="Small transparent PNG, square · shown at 48 × 48 px"
                        value={f.value}
                        blockKey={BLOCK_KEY}
                        fieldPath="cursor_image"
                        token={token}
                        allowEmpty
                        disabled={submitting}
                        onUploaded={(path) =>
                          form.setValue("cursor_image", path, {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }
                        onSuccess={onSuccess}
                      />
                    </FormControl>
                    <FormMessage />
                    {f.value ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={submitting}
                        onClick={() => void onUseDefaultCursor()}
                      >
                        Use the default triangle
                      </Button>
                    ) : null}
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="cursor_hotspot"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Click point</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={submitting}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Choose click point" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {HERO_SLIDER_CURSOR_HOTSPOT_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Which point of your icon is the exact mouse position.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </EditorCard>

          {fields.map((field, index) => (
            <EditorCard
              key={field.id}
              title={`Slide ${index + 1}`}
              hint="Upload a product image and background per slide, then link the button to a product."
            >
              <div className="grid gap-3 lg:grid-cols-2">
                <FormField
                  control={form.control}
                  name={`slides.${index}.product_image`}
                  render={({ field: f }) => (
                    <FormItem>
                      <FormControl>
                        <HomeImageField
                          label="Product image"
                          description="Transparent PNG/WebP works best · JPEG/PNG/WebP/GIF · max 1 MB · always resized on the server"
                          value={f.value}
                          blockKey={BLOCK_KEY}
                          fieldPath={`slides.${index}.product_image`}
                          token={token}
                          disabled={submitting}
                          onUploaded={(path) =>
                            form.setValue(`slides.${index}.product_image`, path, {
                              shouldDirty: true,
                              shouldValidate: true,
                            })
                          }
                          onSuccess={onSuccess}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`slides.${index}.bg_image`}
                  render={({ field: f }) => (
                    <FormItem>
                      <FormControl>
                        <HomeImageField
                          label="Background image"
                          description="Soft backdrop behind the text · JPEG/PNG/WebP/GIF · max 1 MB · always resized on the server"
                          value={f.value}
                          blockKey={BLOCK_KEY}
                          fieldPath={`slides.${index}.bg_image`}
                          token={token}
                          disabled={submitting}
                          onUploaded={(path) =>
                            form.setValue(`slides.${index}.bg_image`, path, {
                              shouldDirty: true,
                              shouldValidate: true,
                            })
                          }
                          onSuccess={onSuccess}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name={`slides.${index}.eyebrow`}
                  render={({ field: f }) => (
                    <FormItem>
                      <FormLabel>Eyebrow</FormLabel>
                      <FormControl>
                        <Input placeholder="Widescreen 4k" {...f} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`slides.${index}.price_label`}
                  render={({ field: f }) => (
                    <FormItem>
                      <FormLabel>Price (Taka)</FormLabel>
                      <FormControl>
                        <Input placeholder="৳18,099" {...f} />
                      </FormControl>
                      <FormDescription>
                        Use ৳, Tk or BDT. Dollar prices are rejected.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name={`slides.${index}.headline`}
                render={({ field: f }) => (
                  <FormItem>
                    <FormLabel>Headline</FormLabel>
                    <FormControl>
                      <Input placeholder="DIGITAL SLR CAMERA HIGH DEFINITION" {...f} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name={`slides.${index}.subtext`}
                render={({ field: f }) => (
                  <FormItem>
                    <FormLabel>Subtext</FormLabel>
                    <FormControl>
                      <Input placeholder="Sumptuous, filling, and temptingly" {...f} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField
                  control={form.control}
                  name={`slides.${index}.discount_percent`}
                  render={({ field: f }) => (
                    <FormItem>
                      <FormLabel>Discount %</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="70"
                          value={f.value ?? ""}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const n = Number(raw);
                            f.onChange(raw === "" || Number.isNaN(n) ? null : n);
                          }}
                          onBlur={f.onBlur}
                          name={f.name}
                          ref={f.ref}
                        />
                      </FormControl>
                      <FormDescription>Leave empty to hide “Up to …%”.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`slides.${index}.cta_label`}
                  render={({ field: f }) => (
                    <FormItem>
                      <FormLabel>Button text</FormLabel>
                      <FormControl>
                        <Input placeholder="SHOP NOW" {...f} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`slides.${index}.product_image_alt`}
                  render={({ field: f }) => (
                    <FormItem>
                      <FormLabel>Product image alt</FormLabel>
                      <FormControl>
                        <Input placeholder="Digital SLR camera" {...f} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name={`slides.${index}.cta_href`}
                render={({ field: f }) => (
                  <FormItem>
                    <FormLabel>Button link (product URL)</FormLabel>
                    <FormControl>
                      <PromoProductLinkField
                        token={token}
                        value={f.value}
                        disabled={submitting}
                        onChange={f.onChange}
                        onProductPicked={(picked) => {
                          form.setValue(`slides.${index}.cta_href`, picked.href, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          if (picked.priceLabel) {
                            form.setValue(
                              `slides.${index}.price_label`,
                              picked.priceLabel,
                              { shouldDirty: true, shouldValidate: true },
                            );
                          }
                          form.setValue(
                            `slides.${index}.product_image_alt`,
                            picked.name,
                            { shouldDirty: true, shouldValidate: true },
                          );
                          if (picked.image) {
                            form.setValue(
                              `slides.${index}.product_image`,
                              picked.image,
                              { shouldDirty: true, shouldValidate: true },
                            );
                          }
                        }}
                      />
                    </FormControl>
                    <FormDescription>
                      A storefront path such as{" "}
                      <code className="text-xs">/shop/your-product-slug</code> or{" "}
                      <code className="text-xs">/shop?category=laptops</code>. Searching
                      a product fills the link, price, alt text and image for you.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting || index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp /> Move up
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting || index === fields.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown /> Move down
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  disabled={submitting || fields.length <= 1}
                  onClick={() => void onRemoveSlide(index)}
                >
                  <Trash2 /> Remove slide
                </Button>
              </div>
            </EditorCard>
          ))}

          <Button
            type="button"
            variant="outline"
            disabled={submitting || fields.length >= MAX_SLIDES}
            onClick={() => append({ ...EMPTY_SLIDE })}
          >
            <Plus /> Add slide ({fields.length}/{MAX_SLIDES})
          </Button>

          <StickyEditorActions
            dirty={form.formState.isDirty}
            saving={submitting}
            onReset={() => void onResetSlides()}
            saveLabel="Save hero slides"
          />
        </form>
      </Form>
    </div>
  );
}

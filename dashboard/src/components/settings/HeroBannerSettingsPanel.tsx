import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, ImagePlus, Lightbulb, Upload } from "lucide-react";
import { ApiError, apiFetch, apiUpload } from "@/lib/api";
import {
  heroToSideFormValues,
  homeHeroSideFormSchema,
  validateHomeHeroImageFile,
  type HomeHeroApiResponse,
  type HomeHeroDto,
  type HomeHeroSideFormValues,
  type HomeHeroImageSlot,
} from "@/lib/validators/homeHero";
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
import { cn } from "@/lib/utils";
import { useStableCallback } from "@/hooks/use-stable-callback";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { PromoProductLinkField } from "@/components/settings/home/PromoProductLinkField";
import {
  checkImageDimensions,
  imageUploadHint,
  type ImagePresetKey,
} from "@/lib/imagePresets";
import { ImageSizeBadge } from "@/components/dashboard/image-size-badge";
import { WhereItShows } from "@/components/settings/home/HomeEditorChrome";
import { HeroSliderEditor } from "@/components/settings/HeroSliderEditor";
import { resolveHomeImagePreview } from "@/components/settings/home/HomeImageField";

type Props = {
  token: string;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
};

/** Built-in storefront art (also mirrored under dashboard /public). */
const DEFAULT_HERO_IMAGES: Record<HomeHeroImageSlot, string> = {
  main_product: "/images/camera.png",
  main_bg: "/images/hero_bg_06 1.png",
  side_product: "/images/img_57 1.png",
  side_bg: "/images/hero_bg_06 1.png",
};

const SLOT_LABEL: Record<HomeHeroImageSlot, string> = {
  main_product: "Main product image",
  main_bg: "Main background image",
  side_product: "Side product image",
  side_bg: "Side background image",
};

function uploadedPath(
  hero: HomeHeroDto | null,
  slot: HomeHeroImageSlot,
): string | null {
  if (!hero) return null;
  switch (slot) {
    case "main_product":
      return hero.main.product_image?.path ?? null;
    case "main_bg":
      return hero.main.bg_image?.path ?? null;
    case "side_product":
      return hero.side.product_image?.path ?? null;
    case "side_bg":
      return hero.side.bg_image?.path ?? null;
  }
}

/** Image the storefront actually shows right now (upload or built-in). */
function displayImage(
  hero: HomeHeroDto | null,
  slot: HomeHeroImageSlot,
): { src: string; isCustom: boolean } {
  const custom = uploadedPath(hero, slot);
  if (custom) return { src: resolveHomeImagePreview(custom), isCustom: true };
  return {
    src: resolveHomeImagePreview(DEFAULT_HERO_IMAGES[slot]),
    isCustom: false,
  };
}

function PercentField({
  field,
  placeholder,
}: {
  field: {
    value: number | null;
    onChange: (v: number | null) => void;
    onBlur: () => void;
    name: string;
    ref: React.Ref<HTMLInputElement>;
  };
  placeholder: string;
}) {
  return (
    <Input
      type="number"
      min={0}
      max={100}
      placeholder={placeholder}
      value={field.value ?? ""}
      onChange={(e) => {
        const raw = e.target.value;
        const n = Number(raw);
        field.onChange(raw === "" || Number.isNaN(n) ? null : n);
      }}
      onBlur={field.onBlur}
      name={field.name}
      ref={field.ref}
    />
  );
}

const HERO_SLOT_PRESET: Record<HomeHeroImageSlot, ImagePresetKey> = {
  main_product: "heroMainProduct",
  main_bg: "heroMainBg",
  side_product: "heroSideProduct",
  side_bg: "heroSideBg",
};

/** Compact row: small thumbnail, label + size hint, and one replace button. */
function HeroImageSlot({
  slot,
  hero,
  uploading,
  disabled,
  onPick,
  inputRef,
  onFile,
  notice,
}: {
  slot: HomeHeroImageSlot;
  hero: HomeHeroDto | null;
  uploading: boolean;
  disabled: boolean;
  onPick: () => void;
  inputRef: (el: HTMLInputElement | null) => void;
  onFile: (file: File | null) => void;
  /** Note shown under the image row (tips, or what an auto-fill from a product did). */
  notice?: { tone: "tip" | "done"; text: string } | null;
}) {
  const { src, isCustom } = displayImage(hero, slot);
  const label = SLOT_LABEL[slot];
  const isBg = slot.endsWith("_bg");

  return (
    <div className="rounded-xl border border-border bg-background p-3">
    <div className="flex items-center gap-3">
      <div
        className={cn(
          "relative h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-muted/40",
        )}
      >
        <img
          key={src}
          src={src}
          alt={`${label} — currently on storefront`}
          className={cn(
            "size-full animate-in fade-in duration-300",
            isBg ? "object-cover opacity-80" : "object-contain p-1.5",
          )}
        />
        {uploading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-background/70 text-[11px] font-medium">
            Uploading…
          </div>
        ) : null}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold tracking-tight">
          {label}
          <ImageSizeBadge preset={HERO_SLOT_PRESET[slot]} />
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
              isCustom
                ? "bg-brand-primary/15 text-brand-primary"
                : "bg-muted text-muted-foreground",
            )}
          >
            {isCustom ? "Custom" : "Default"}
          </span>
        </p>
        <p className="text-[11px] leading-snug text-muted-foreground">
          {imageUploadHint(HERO_SLOT_PRESET[slot], 1)}
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0"
        disabled={disabled || uploading}
        onClick={onPick}
      >
        {isCustom ? (
          <Upload className="size-3.5" />
        ) : (
          <ImagePlus className="size-3.5" />
        )}
        {uploading ? "Uploading…" : isCustom ? "Change" : "Replace"}
      </Button>
    </div>
    {notice ? (
      <p
        className={cn(
          "mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] leading-snug",
          notice.tone === "done"
            ? "border-brand-primary/40 bg-brand-primary/10 text-foreground"
            : "border-border bg-muted/40 text-muted-foreground",
        )}
      >
        {notice.tone === "done" ? (
          <CheckCircle2 className="mt-px size-3.5 shrink-0 text-brand-primary" />
        ) : (
          <Lightbulb className="mt-px size-3.5 shrink-0" />
        )}
        <span>{notice.text}</span>
      </p>
    ) : null}
    </div>
  );
}

function LiveHeroPreview({
  values,
  hero,
}: {
  values: HomeHeroSideFormValues;
  hero: HomeHeroDto | null;
}) {
  const sideBg = displayImage(hero, "side_bg").src;
  const sideProduct = displayImage(hero, "side_product").src;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-muted/20">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div>
          <p className="text-sm font-semibold">Live preview</p>
          <p className="text-[11px] text-muted-foreground">
            What shoppers see now — text updates as you type; images update after
            upload.
          </p>
        </div>
      </div>
      <div className="grid gap-3 p-3 lg:grid-cols-12">
        <div className="flex min-h-44 items-center justify-center rounded-lg border border-dashed border-border bg-background/60 p-4 text-center lg:col-span-8">
          <p className="max-w-xs text-xs text-muted-foreground">
            The large left banner is the <span className="font-medium text-foreground">hero slider</span>.
            Edit its slides in the section above.
          </p>
        </div>

        <div className="relative flex min-h-44 flex-col justify-between overflow-hidden rounded-lg border border-border bg-background p-4 lg:col-span-4">
          <img
            src={sideBg}
            alt=""
            aria-hidden
            className="absolute inset-0 size-full object-cover opacity-35"
          />
          {values.side_offer_percent != null ? (
            <div className="absolute right-3 top-10 z-20 flex size-12 flex-col items-center justify-center rounded-full bg-brand-primary text-center text-white shadow">
              <span className="text-xs font-black leading-none">
                {values.side_offer_percent}%
              </span>
              {values.side_offer_label ? (
                <span className="text-[9px] font-semibold leading-tight">
                  {values.side_offer_label}
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="relative z-10 space-y-1.5 pr-10">
            {values.side_badge_label ? (
              <span className="inline-block rounded bg-brand-primary px-2 py-0.5 text-[10px] font-bold text-white">
                {values.side_badge_label}
              </span>
            ) : null}
            <p className="text-sm font-bold uppercase leading-snug">
              {values.side_headline || "Side headline"}
            </p>
            {values.side_discount_percent != null ? (
              <p className="text-xl font-black text-brand-primary">
                {values.side_discount_percent}%
              </p>
            ) : null}
            <span className="inline-flex rounded-full border-2 border-brand-primary px-2.5 py-1 text-[10px] font-bold uppercase text-brand-primary">
              {values.side_cta_label || "CTA"}
            </span>
          </div>
          <div className="relative z-10 mx-auto mt-2 h-24 w-28">
            <img
              src={sideProduct}
              alt="Side product"
              className="size-full object-contain"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function HeroBannerSettingsPanel({
  token,
  onError: onErrorProp,
  onSuccess: onSuccessProp,
}: Props) {
  const onError = useStableCallback(onErrorProp);
  const onSuccess = useStableCallback(onSuccessProp);
  const confirm = useConfirm();
  const [productNotice, setProductNotice] = useState<string | null>(null);
  const [hero, setHero] = useState<HomeHeroDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploadingSlot, setUploadingSlot] = useState<HomeHeroImageSlot | null>(
    null,
  );
  const fileRefs = useRef<Record<HomeHeroImageSlot, HTMLInputElement | null>>({
    main_product: null,
    main_bg: null,
    side_product: null,
    side_bg: null,
  });

  const form = useForm<HomeHeroSideFormValues>({
    resolver: zodResolver(homeHeroSideFormSchema),
    defaultValues: {
      side_badge_label: "",
      side_offer_percent: null,
      side_offer_label: "",
      side_headline: "",
      side_discount_percent: null,
      side_cta_label: "SHOP NOW",
      side_cta_href: "/shop",
    },
  });

  const watched = useWatch({ control: form.control });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const data = await apiFetch<HomeHeroApiResponse>(
          "/api/dashboard/home-hero",
          { token },
        );
        if (cancelled) return;
        setHero(data.hero);
        form.reset(heroToSideFormValues(data.hero));
      } catch (err) {
        if (!cancelled) {
          onError(
            err instanceof ApiError
              ? err.message
              : "Failed to load home hero",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [token, form, onError]);

  async function onSubmit(values: HomeHeroSideFormValues) {
    try {
      const data = await apiFetch<HomeHeroApiResponse>(
        "/api/dashboard/home-hero",
        {
          method: "PATCH",
          token,
          body: {
            side_badge_label: values.side_badge_label || null,
            side_offer_percent: values.side_offer_percent,
            side_offer_label: values.side_offer_label || null,
            side_headline: values.side_headline,
            side_discount_percent: values.side_discount_percent,
            side_cta_label: values.side_cta_label,
            side_cta_href: values.side_cta_href,
          },
        },
      );
      setHero(data.hero);
      form.reset(heroToSideFormValues(data.hero));
      onSuccess(data.message ?? "Home hero saved");
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Save failed");
    }
  }

  /**
   * A product was picked for the side CTA: fill the link and headline, then (after a confirm)
   * replace the side product image with that product's photo, fitted to the card on the server.
   */
  async function onProductPicked(picked: { id: string; href: string; name: string }) {
    form.setValue("side_cta_href", picked.href, { shouldDirty: true, shouldValidate: true });
    form.setValue("side_headline", picked.name.slice(0, 200), {
      shouldDirty: true,
      shouldValidate: true,
    });

    const ok = await confirm({
      title: `Use “${picked.name}” photo for the side card?`,
      description:
        "The current side product image is replaced right away with this product's photo, fitted to the card size. The old image is deleted and cannot be restored. The link and headline are filled in the form and go live when you save.",
      confirmLabel: "Replace image",
      tone: "warning",
    });
    if (!ok) {
      setProductNotice(null);
      return;
    }
    setUploadingSlot("side_product");
    try {
      const data = await apiFetch<HomeHeroApiResponse>(
        "/api/dashboard/home-hero/images/side_product/from-product",
        { method: "POST", token, body: { product_id: picked.id } },
      );
      setHero(data.hero);
      setProductNotice(picked.name);
      onSuccess(data.message ?? "Side product image updated");
    } catch (err) {
      setProductNotice(null);
      onError(err instanceof ApiError ? err.message : "Could not use the product image");
    } finally {
      setUploadingSlot(null);
    }
  }

  async function onImageFile(slot: HomeHeroImageSlot, file: File | null) {
    if (!file) return;
    const typeCheck = validateHomeHeroImageFile(file);
    const checked = typeCheck.ok
      ? await checkImageDimensions(file, HERO_SLOT_PRESET[slot])
      : typeCheck;
    if (!checked.ok) {
      onError(checked.message);
      const input = fileRefs.current[slot];
      if (input) input.value = "";
      return;
    }
    setUploadingSlot(slot);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const data = await apiUpload<HomeHeroApiResponse>(
        `/api/dashboard/home-hero/images/${slot}`,
        fd,
        { token },
      );
      setHero(data.hero);
      onSuccess(data.message ?? "Image updated — now live on the storefront");
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Upload failed");
    } finally {
      setUploadingSlot(null);
      const input = fileRefs.current[slot];
      if (input) input.value = "";
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <HeroSliderEditor token={token} onError={onError} onSuccess={onSuccess} />
        <p className="text-sm text-muted-foreground">Loading side promo…</p>
      </div>
    );
  }

  const previewValues = (watched ?? form.getValues()) as HomeHeroSideFormValues;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h3 className="text-sm font-semibold">Main banner slider</h3>
        <HeroSliderEditor token={token} onError={onError} onSuccess={onSuccess} />
      </div>

      <div className="space-y-3 border-t border-border pt-6">
        <h3 className="text-sm font-semibold">Side promo card</h3>
        <WhereItShows
          type="Hero"
          where="Top of the home page — narrow card to the right of the slider"
          description="Side: badge, offer, headline, CTA, images."
        />
        <LiveHeroPreview values={previewValues} hero={hero} />
      </div>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((v) => void onSubmit(v))}
          className="space-y-6"
          noValidate
        >
          {/* ── Side promo ──────────────────────────────────────────── */}
          <section className="space-y-4 rounded-xl border border-border bg-background p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-semibold">Side promo</h3>
              <p className="text-xs text-muted-foreground">
                Narrow right card. Thumbnails show what the storefront uses now;
                uploads go live immediately.
              </p>
            </div>

            <div className="grid gap-3">
              <HeroImageSlot
                slot="side_product"
                hero={hero}
                uploading={uploadingSlot === "side_product"}
                disabled={!!uploadingSlot}
                onPick={() => fileRefs.current.side_product?.click()}
                inputRef={(el) => {
                  fileRefs.current.side_product = el;
                }}
                onFile={(f) => void onImageFile("side_product", f)}
                notice={
                  productNotice
                    ? {
                        tone: "done",
                        text: `Filled from “${productNotice}”. Its photo was fitted to 440 × 480 px (11:12) and centred on a transparent background, so it sits evenly in the card. A transparent PNG/WebP cut-out looks best — upload your own any time.`,
                      }
                    : {
                        tone: "tip",
                        text: "Tip: search a product in “CTA link” below and its photo is fitted to this size for you (440 × 480 px, 11:12, transparent background).",
                      }
                }
              />
              <HeroImageSlot
                slot="side_bg"
                hero={hero}
                uploading={uploadingSlot === "side_bg"}
                disabled={!!uploadingSlot}
                onPick={() => fileRefs.current.side_bg?.click()}
                inputRef={(el) => {
                  fileRefs.current.side_bg = el;
                }}
                onFile={(f) => void onImageFile("side_bg", f)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="side_badge_label"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Badge</FormLabel>
                    <FormControl>
                      <Input placeholder="New" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="side_headline"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Headline</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="CLOUD CAM, SECURITY CAMERA"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField
                control={form.control}
                name="side_offer_percent"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Offer %</FormLabel>
                    <FormControl>
                      <PercentField field={field} placeholder="25" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="side_offer_label"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Offer label</FormLabel>
                    <FormControl>
                      <Input placeholder="offer" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="side_discount_percent"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Discount %</FormLabel>
                    <FormControl>
                      <PercentField field={field} placeholder="70" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="side_cta_label"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>CTA label</FormLabel>
                    <FormControl>
                      <Input placeholder="SHOP NOW" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="side_cta_href"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>CTA link</FormLabel>
                  <FormControl>
                    <PromoProductLinkField
                      token={token}
                      value={field.value}
                      disabled={form.formState.isSubmitting || !!uploadingSlot}
                      onChange={field.onChange}
                      onProductPicked={(picked) => void onProductPicked(picked)}
                    />
                  </FormControl>
                  <FormDescription>
                    A storefront path such as{" "}
                    <code className="text-xs">/shop/your-product-slug</code>.
                    Searching a product fills this link and the headline, and offers
                    to use its photo as the side product image.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </section>

          {/* Spacer so sticky bar doesn't cover the last fields */}
          <div className="h-16" aria-hidden />

          <div className="sticky bottom-3 z-20 rounded-2xl border border-border/80 bg-background/95 p-3 shadow-lg backdrop-blur supports-backdrop-filter:bg-background/80">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 text-sm text-muted-foreground">
                {form.formState.isDirty
                  ? "You have unsaved text changes."
                  : "Text edits need Save. Image uploads apply immediately."}
              </p>
              <Button
                type="submit"
                size="lg"
                disabled={form.formState.isSubmitting || !form.formState.isDirty}
              >
                {form.formState.isSubmitting ? "Saving…" : "Save side promo"}
              </Button>
            </div>
          </div>
        </form>
      </Form>
    </div>
  );
}

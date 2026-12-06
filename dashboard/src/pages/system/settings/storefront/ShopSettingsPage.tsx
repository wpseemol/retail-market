import { BadgeDollarSign, LayoutGrid, Palette } from "lucide-react";
import { PriceFormatPicker } from "@/components/settings/PriceFormatPicker";
import { ProductCardThemePicker } from "@/components/settings/ProductCardThemePicker";
import {
    SHOP_FACET_VISIBLE_OPTIONS,
    SHOP_PAGINATION_OPTIONS,
    SHOP_PER_PAGE_OPTIONS,
    SHOP_VIEW_OPTIONS,
    type SiteSettingsFormValues,
} from "@/lib/validators/siteSettings";

type ShopDefaultView = SiteSettingsFormValues["shop_default_view"];
type ShopPaginationMode = SiteSettingsFormValues["shop_pagination_mode"];
import { SettingsSection } from "@/components/settings/SettingsSection";
import {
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
import { GeneralSettingsForm } from "../GeneralSettingsForm";
import { useSiteSettings } from "../settingsContext";

type NumberField =
    | "shop_products_per_page"
    | "shop_categories_visible"
    | "shop_brands_visible";

function nearestOption(value: number, options: readonly number[]): number {
    if ((options as readonly number[]).includes(value)) return value;
    return options.reduce((best, n) =>
        Math.abs(n - value) < Math.abs(best - value) ? n : best,
    );
}

function CountSelect({
    name,
    label,
    description,
    options,
    suffix,
}: {
    name: NumberField;
    label: string;
    description: string;
    options: readonly number[];
    suffix: string;
}) {
    const { form } = useSiteSettings();
    return (
        <FormField
            control={form.control}
            name={name}
            render={({ field }) => {
                const selected = nearestOption(
                    Number.isFinite(Number(field.value)) ? Number(field.value) : options[0],
                    options,
                );
                return (
                    <FormItem>
                        <FormLabel>{label}</FormLabel>
                        <Select
                            value={String(selected)}
                            onValueChange={(v) => {
                                form.setValue(name, Number(v), {
                                    shouldDirty: true,
                                    shouldTouch: true,
                                    shouldValidate: true,
                                });
                            }}
                            disabled={form.formState.isSubmitting}
                        >
                            <FormControl>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select count" />
                                </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                                {options.map((n) => (
                                    <SelectItem key={n} value={String(n)}>
                                        {n} {suffix}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <FormDescription>{description}</FormDescription>
                        <FormMessage />
                    </FormItem>
                );
            }}
        />
    );
}

function LabelInput({
    name,
    label,
    placeholder,
    description,
}: {
    name: keyof Pick<SiteSettingsFormValues, "shop_see_all_label" | "shop_show_less_label">;
    label: string;
    placeholder: string;
    description: string;
}) {
    const { form } = useSiteSettings();
    return (
        <FormField
            control={form.control}
            name={name}
            render={({ field }) => (
                <FormItem>
                    <FormLabel>{label}</FormLabel>
                    <FormControl>
                        <Input placeholder={placeholder} {...field} />
                    </FormControl>
                    <FormDescription>{description}</FormDescription>
                    <FormMessage />
                </FormItem>
            )}
        />
    );
}

export function ShopSettingsPage() {
    const { form } = useSiteSettings();
    const paginationMode = form.watch("shop_pagination_mode");
    const cardPriceFormat = form.watch("shop_card_price_format");

    return (
        <GeneralSettingsForm>
            <SettingsSection
                title="Shop catalog"
                description="Global /shop defaults only. Each store owner sets their own page theme, accent color, and layout under Stores → Edit store / Customize store page — not here."
                icon={LayoutGrid}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        control={form.control}
                        name="shop_default_view"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Default product view</FormLabel>
                                <Select
                                    value={field.value}
                                    onValueChange={(value) => {
                                        form.setValue(
                                            "shop_default_view",
                                            value as ShopDefaultView,
                                            {
                                                shouldDirty: true,
                                                shouldTouch: true,
                                                shouldValidate: true,
                                            },
                                        );
                                    }}
                                    disabled={form.formState.isSubmitting}
                                >
                                    <FormControl>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select view" />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {SHOP_VIEW_OPTIONS.map((opt) => (
                                            <SelectItem key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormDescription>
                                    Initial layout when shoppers open /shop (they can still switch in the
                                    toolbar).
                                </FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="shop_pagination_mode"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Pagination</FormLabel>
                                <Select
                                    value={field.value}
                                    onValueChange={(value) => {
                                        const mode = value as ShopPaginationMode;
                                        form.setValue("shop_pagination_mode", mode, {
                                            shouldDirty: true,
                                            shouldTouch: true,
                                            shouldValidate: true,
                                        });
                                        if (mode === "pages") {
                                            const current = Number(
                                                form.getValues("shop_products_per_page"),
                                            );
                                            form.setValue(
                                                "shop_products_per_page",
                                                nearestOption(
                                                    Number.isFinite(current) ? current : 12,
                                                    SHOP_PER_PAGE_OPTIONS,
                                                ),
                                                { shouldDirty: true, shouldValidate: true },
                                            );
                                        }
                                    }}
                                    disabled={form.formState.isSubmitting}
                                >
                                    <FormControl>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select pagination" />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {SHOP_PAGINATION_OPTIONS.map((opt) => (
                                            <SelectItem key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormDescription>
                                    {paginationMode === "infinite"
                                        ? "Shoppers keep scrolling and the next batch loads. They do not pick how many products appear at once."
                                        : "Numbered pages show page 1, page 2 and Next. Shoppers can choose how many products each page shows."}
                                </FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    {paginationMode === "pages" ? (
                        <CountSelect
                            name="shop_products_per_page"
                            label="Products per page"
                            description="How many products each numbered page shows. Shoppers can still switch this in the shop toolbar."
                            options={SHOP_PER_PAGE_OPTIONS}
                            suffix="per page"
                        />
                    ) : null}
                    <CountSelect
                        name="shop_categories_visible"
                        label="Categories shown"
                        description="How many categories appear before the expand button."
                        options={SHOP_FACET_VISIBLE_OPTIONS}
                        suffix="categories"
                    />
                    <CountSelect
                        name="shop_brands_visible"
                        label="Brands shown"
                        description="How many brands appear before the expand button."
                        options={SHOP_FACET_VISIBLE_OPTIONS}
                        suffix="brands"
                    />
                    <LabelInput
                        name="shop_see_all_label"
                        label="Expand button label"
                        placeholder="See all"
                        description="Shown when more categories/brands are hidden."
                    />
                    <LabelInput
                        name="shop_show_less_label"
                        label="Collapse button label"
                        placeholder="Show less"
                        description="Shown after the list is expanded."
                    />
                </div>
            </SettingsSection>

            <SettingsSection
                title="Product card theme"
                description="Pick how product cards look across the storefront (shop grid and list). The choice is saved with the rest of the Shop settings and goes live right after Save."
                icon={Palette}
            >
                <FormField
                    control={form.control}
                    name="shop_card_theme"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <ProductCardThemePicker
                                    value={field.value}
                                    disabled={form.formState.isSubmitting}
                                    priceFormat={cardPriceFormat}
                                    onChange={(next) =>
                                        form.setValue("shop_card_theme", next, {
                                            shouldDirty: true,
                                            shouldTouch: true,
                                            shouldValidate: true,
                                        })
                                    }
                                />
                            </FormControl>
                            <FormDescription>
                                Offer prices always show the selling price large with the original price
                                small and struck through, whatever theme you pick.
                            </FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </SettingsSection>

            <SettingsSection
                title="Price format"
                description="How prices are written on the storefront. Pick one look for product cards and, separately, one for the single product page. Cart, checkout and orders keep the standard “BDT 1,234” look."
                icon={BadgeDollarSign}
            >
                <div className="grid gap-6">
                    <FormField
                        control={form.control}
                        name="shop_card_price_format"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Product cards</FormLabel>
                                <FormControl>
                                    <PriceFormatPicker
                                        label="Price format on product cards"
                                        value={field.value}
                                        disabled={form.formState.isSubmitting}
                                        onChange={(next) =>
                                            form.setValue("shop_card_price_format", next, {
                                                shouldDirty: true,
                                                shouldTouch: true,
                                                shouldValidate: true,
                                            })
                                        }
                                    />
                                </FormControl>
                                <FormDescription>
                                    Shop grid and list, home sections, deals, wishlist and store pages.
                                </FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="shop_page_price_format"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Single product page</FormLabel>
                                <FormControl>
                                    <PriceFormatPicker
                                        large
                                        label="Price format on the product page"
                                        value={field.value}
                                        disabled={form.formState.isSubmitting}
                                        onChange={(next) =>
                                            form.setValue("shop_page_price_format", next, {
                                                shouldDirty: true,
                                                shouldTouch: true,
                                                shouldValidate: true,
                                            })
                                        }
                                    />
                                </FormControl>
                                <FormDescription>
                                    The main price at the top of a product page and in quick view.
                                </FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>
            </SettingsSection>
        </GeneralSettingsForm>
    );
}

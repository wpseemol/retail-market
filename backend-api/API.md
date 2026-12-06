# Retail Market — Backend API

> **Audience:** Frontend developers, Cursor, Claude, Gemini, and other coding agents.  
> **Base URL (local):** `http://localhost:8001`  
> **Source of truth:** Express routes under `backend-api/src/routes/` mounted in `backend-api/src/server.ts`.

Use this file when building dashboard or storefront clients. Prefer exact paths, field names, and roles from this document.

---

## Quick start

```http
Authorization: Bearer <accessToken>
Content-Type: application/json
```

| Item | Value |
|------|--------|
| Default port | `8001` (`PORT` env) |
| Auth header | `Authorization: Bearer <accessToken>` |
| Login returns | `accessToken`, `refreshToken`, and deprecated `token` (= access) |
| Uploads public URL | `local`: `{PUBLIC_API_URL}/uploads/{file_path}/{file_name}`. `s3` / `r2`: `{S3_PUBLIC_BASE_URL}/{file_path}/{file_name}` |
| CORS (default) | `http://localhost:3000`, `http://localhost:4173`, `http://localhost:5173`, `https://niyenin-frontend.vercel.app`, `https://niyenin-dashboard.vercel.app` |
| App keys | Every `/api` route except `GET /api/health` and the SSLCOMMERZ callbacks requires `X-Public-Key` and `X-Api-Secret`. Product images under `/uploads` stay public. |

### Roles

| Role | App |
|------|-----|
| `customer` | Storefront (`/api/auth`, `/api/customer/*`) |
| `super_admin`, `admin`, `moderator`, `vendor` | Dashboard (`/api/dashboard/*`) |

**Elevated staff** (mutate catalog): `super_admin` \| `admin` \| `moderator`  
**STAFF** (dashboard login): elevated + `vendor`

### Session lifetimes (role-based JWTs)

| Role | Access JWT | Refresh JWT | Notes |
|------|------------|-------------|--------|
| `customer` | `JWT_ACCESS_EXPIRES_IN` (default `1h`) | `JWT_REFRESH_EXPIRES_IN` (default `365d`) | Storefront stay logged in ~1 year; guest cart cookie also ~365d |
| `super_admin`, `admin`, `moderator` | `JWT_STAFF_ACCESS_EXPIRES_IN` (default `15m`) | `JWT_STAFF_REFRESH_EXPIRES_IN` (default `365d`) | Dashboard stay logged in ~1 year; access rotates via refresh |
| `vendor` | `JWT_VENDOR_ACCESS_EXPIRES_IN` (default `1h`) | `JWT_VENDOR_REFRESH_EXPIRES_IN` (default `365d`) | Store owner dashboard stay logged in ~1 year |

**Session revocation.** Every access token carries `sid` (`user_sessions.id`). `requireAuth` rejects a token whose session is revoked with **`401 SESSION_REVOKED`**, so logout and "sign out other devices" take effect immediately, not when the access token expires.

- `POST /api/auth/logout` and `POST /api/dashboard/auth/logout` revoke the current session (see below).
- Changing the password (`/api/auth/me/password`, `/api/dashboard/auth/change-password`), enabling 2FA while signed in, or disabling 2FA signs out every **other** session of that user.
- Staff refresh tokens rotate with reuse detection (an old refresh token revokes the session). **Customer refresh returns the same `refreshToken`** with a new access token: the storefront refreshes inside React Server Components, where a rotated cookie could not be saved. Revoking the session still ends it.

### Common error shape

```json
{ "message": "Human-readable reason" }
```

Optional extras:

```json
{ "message": "...", "errors": { "field": ["..."] }, "code": "MACHINE_CODE" }
```

| Status | Meaning |
|--------|---------|
| 400 | Validation / bad input / upload |
| 401 | Missing/invalid token or credentials |
| 403 | Wrong role or inactive account |
| 404 | Not found |
| 409 | Unique conflict (slug, email, …) |
| 429 | Rate limited (`code` ends with `_RATE_LIMITED`; `Retry-After` header set) |
| 500 | Internal error |

### Rate limits and optional Redis

Limits are per client IP (or account field where noted). Storage is **in-memory** by default. Set optional `REDIS_URL` (Upstash or Redis) to share counters and the short public GET cache across workers. Empty `REDIS_URL` is correct for one Passenger process on Spaceship.

| Scope | Limit | Notes |
|-------|-------|-------|
| Global `/api/*` | 300 / minute / IP | Skips `GET /api/health` and SSLCOMMERZ success/fail/cancel/IPN |
| Login (IP / account) | 40 / 15 min · 8 / 15 min | Storefront + dashboard share the IP bucket. The account bucket keys on the field each route reads (storefront `email`; dashboard `identifier` → `email` → `phone` → `username`), so extra body fields cannot open a new bucket |
| Authenticator code | 6 / 15 min / account | `POST /api/dashboard/auth/login/2fa` and `/2fa/confirm`, keyed by the verified challenge / setup token (`TWO_FACTOR_LOGIN_RATE_LIMITED`, `TWO_FACTOR_CONFIRM_RATE_LIMITED`) |
| Password / code re-check | 10 / 15 min / user | `/api/auth/me/password`, `/api/dashboard/auth/change-password`, `/2fa/disable`, `/2fa/recovery-codes` (`CREDENTIAL_CHECK_RATE_LIMITED`) |
| Register | 10 / hour IP · 3 / hour email | |
| Refresh / social | 60 / 15 min · 20 / 15 min | |
| Place order / wholesale | 10 / 10 min / IP | `POST /api/customer/orders`, `/bulk` |
| Shipping quote | 40 / 10 min / IP | |
| Payment retry | 10 / 10 min / IP | `POST /api/payments/sslcommerz/retry` |
| Coupon preview | 20 / 10 min / IP | existing |
| Reviews | eligibility / submit / manage | existing |

**Public GET cache** (`cacheJsonGet` via `REDIS_URL` or in-memory): skipped when `Authorization` is present. Response may include `X-Cache: HIT|MISS`. Cleared when dashboard writes call `revalidateFrontend` (tag → prefix map in `lib/responseCache.ts`).

| TTL | Routes |
|-----|--------|
| **~90 s** (catalog/home) | `GET /api/home/hero`, `/api/home/blocks`, `/api/site-settings`, `/api/categories`, `/api/brands`, `/api/brands/:slug`, `/api/brands/:slug/reviews`, `/api/products`, `/api/products/:idOrSlug`, `/api/products/:idOrSlug/reviews`, `/api/shops`, `/api/shops/:slug`, `/api/shops/:slug/reviews` |
| **~20 s** (search) | `GET /api/products/price-range`, `/api/search/suggest` |
| **~120 s** (pages) | `GET /api/pages/:key` |

Local Docker: `pnpm docker:db` starts Redis on `6379`; set `REDIS_URL=redis://127.0.0.1:6379` (leave empty on Spaceship).

### Security (all string bodies)

Uploaded files under `/uploads/*` are public **except** `seller-kyc/`, which is blocked after URL-decoding and path normalisation (`%2D`, `//`, `..`, upper-case all return `404 PRIVATE_UPLOAD`). Images over ~50 megapixels are refused before decoding. JSON bodies are capped at 100 KB.


String fields are checked for SQL-like payloads, PHP tags/code, JavaScript (`eval`, `Function`, `document.cookie`, …), HTML/script tags, and `javascript:` / `on*=` handlers. Rejected with a clear `message`.

---

## Router map

| Prefix | File | Who |
|--------|------|-----|
| `/api/health` | `routes/health.ts` | Public |
| `/api/auth` | `routes/customerAuth.ts` | Customers |
| `/api/customer/addresses` | `routes/customerAddresses.ts` | Customers |
| `/api/customer/orders` | `routes/customerOrders.ts` | Guests (POST) + customers |
| `/api/customer/wishlist` | `routes/customerWishlist.ts` | Customers only |
| `/api/customer/cart` | `routes/customerCart.ts` | Customers only |
| `/api/cart` | `routes/customerCart.ts` | Public (guest cart pricing) |
| `/api/payments` | `routes/payments.ts` | SSLCOMMERZ callbacks (gateway) + retry (guest/customer) |
| `/api/site-settings` | `routes/publicSiteSettings.ts` | Public |
| `/api/analytics` | `routes/publicAnalytics.ts` | Public |
| `/api/shops` | `routes/publicShops.ts` | Public |
| `/api/brands` | `routes/publicBrands.ts` | Public |
| `/api/sitemap-entries` | `routes/publicSitemap.ts` | Public |
| `/api/pages` | `routes/publicPages.ts` | Public (FAQ, Terms, Privacy) |
| `/api/products/:idOrSlug/reviews` | `routes/productReviews.ts` | Public (verified buyers submit) |
| `/api/products` | `routes/publicProducts.ts` | Public |
| `/api/categories` | `routes/publicCategories.ts` | Public |
| `/api/search` | `routes/publicSearch.ts` | Public |
| `/api/home` | `routes/publicHome.ts` | Public |
| `/api/dashboard/auth` | `routes/dashboardAuth.ts` | Staff |
| `/api/dashboard/users` | `routes/dashboardUsers.ts` | `super_admin` |
| `/api/dashboard/overview` | `routes/dashboardOverview.ts` | `super_admin`, `admin` |
| `/api/dashboard/notifications` | `routes/dashboardNotifications.ts` | Staff |
| `/api/dashboard/orders` | `routes/dashboardOrders.ts` | Staff |
| `/api/dashboard/reviews` | `routes/dashboardReviews.ts` | Staff (vendors: own store only) |
| `/api/dashboard/site-settings` | `routes/dashboardSiteSettings.ts` | `super_admin` |
| `/api/dashboard/home-hero` | `routes/dashboardHomeHero.ts` | `super_admin`, `admin` |
| `/api/dashboard/home-blocks` | `routes/dashboardHomeBlocks.ts` | `super_admin` · `admin` |
| `/api/dashboard/chat-data` | `routes/dashboardChatData.ts` | `super_admin` |
| `/api/dashboard/shops` | `routes/dashboardVendors.ts` | `super_admin`, `admin` (read + design), `moderator` (read + team), `vendor` (member shops) |
| `/api/dashboard/seo` | `routes/dashboardSeo.ts` | `super_admin`, `admin` |
| `/api/dashboard/pages` | `routes/dashboardPages.ts` | `super_admin`, `admin` |
| `/api/dashboard/categories` | `routes/dashboardCategories.ts` | Staff |
| `/api/dashboard/brands` | `routes/dashboardBrands.ts` | Staff (showcase: `super_admin`, `admin`, linked vendor) |
| `/api/dashboard/products` | `routes/dashboardProducts.ts` | Staff |
| `/api/dashboard/backups` | `routes/dashboardBackups.ts` | `super_admin` |

Static files: `GET /uploads/*` (only when `STORAGE_DRIVER=local`, or for older rows with `medias.disk=public`).

New uploads with `STORAGE_DRIVER=s3` are resized in memory (sharp → WebP, or PNG for the favicon preset) and streamed to the bucket. Nothing is written under `uploads/`. `medias.disk` is `s3`, or `r2` when `S3_ENDPOINT` is `*.r2.cloudflarestorage.com`. `S3_FORCE_PATH_STYLE=true` is required for MinIO. The bucket policy must allow anonymous `GET` on the public prefix; objects are not uploaded with an ACL. Set the storefront `NEXT_PUBLIC_MEDIA_URL` to `S3_PUBLIC_BASE_URL` so Next.js can optimize those images. Private objects can be signed in code with `presignMediaDownload` (`@aws-sdk/s3-request-presigner`, 1–60 minutes); public media uses the base URL above.

---

## Health

### `GET /api/health`

No auth. Used by the Docker `HEALTHCHECK` and the dashboard header badge.

**200**

```json
{ "status": "ok", "service": "backend", "database": "connected", "timestamp": "..." }
```

**503** if the DB is down or doesn't answer within 3 s: `"status": "degraded"`, `"database": "disconnected"`.

- The DB ping result is shared for 5 s, so polling never runs more than one `SELECT 1` per 5 s.
- `Cache-Control: no-store`.

---

## Public analytics — `/api/analytics`

`POST /api/analytics/visit` — no auth. Storefront beacon for visitor-by-country.

```json
{ "path": "/", "referrer": "" }
```

Resolves country from IP (`geoip-lite`). Private IPs → `LO` (Local network).

---

## Public stores — `/api/shops`

No auth. Active stores only (dashboard create/edit stays on `/api/dashboard/shops`).

### `GET /api/shops`

Query: `page` (default 1), `limit` (default 24, max 48), `q?` (search name/slug/description/`search_tags`/tagline/keywords — never owner name).

**200** → `{ stores, pagination }`

`stores[]`: `id`, `shop_name`, `shop_name_bn`, `slug`, `description`, `description_bn`, `search_tags`, `logo`, `banner`, storefront layout fields, `products_count` (no owner / user fields)

### `GET /api/shops/:slug`

Query: `page` (default 1), `limit?` (falls back to store `products_per_page`, max 48), `sort?` (`featured_first`|`newest`|`price_asc`|`price_desc`, default the store's `product_sort`).

**200** → `{ store, products, featured_products, sort, pagination }`

`store` includes: `shop_name_bn` / `description_bn` (optional Bangla, `null` when unset), `logo`, `banner`, `tagline`, `accent_color`, `storefront_theme` (`classic`|`marketplace`|`showcase`), `products_per_page`, `featured_products_count`, `show_banned_brands`, `product_sort`, plus the [showcase payload](#showcase-payload), `brands[]` (active brands linked to this store: `id`, `name`, `name_bn`, `slug`, `image`) and `review_summary` (`average`, `count`, `breakdown`).  
`products[]` include `brand_banned` when linked brand is inactive  
`featured_products`: up to `featured_products_count` featured products

**404** if slug missing or store not active.

### `GET /api/shops/:slug/reviews`

Query: `page`, `limit` (≤20), `sort` (`newest`|`highest`|`lowest`). Approved reviews across the store's active products → `{ summary, reviews[] (each with product { name, slug }), pagination }`.

Dashboard customize: `PATCH /api/dashboard/shops/:idOrSlug` + `POST /:idOrSlug/banner` (multipart field **`banner`** · max **5 MB** · resized) + `PATCH /:idOrSlug/showcase`. Id or **slug** accepted.

### Showcase payload

Shared by stores and brands on the public endpoints:

```ts
{
  tagline: string | null;
  accent_color: string | null;           // "#RRGGBB"
  seo: { title, description, keywords, noindex: boolean, og_image: PublicMedia | null };
  showcase: {
    hero_style: "banner" | "split" | "minimal";
    sections: ("featured" | "products" | "about" | "reviews" | "contact" | "policies")[]; // enabled, in order
    about: string | null;
    contact: { phone, email, address, hours };
    social: { facebook, instagram, youtube, tiktok, x, website };   // https URLs or null
    policies: { shipping, returns };
    announcement: { enabled: true, text, link, tone: "brand" | "info" | "success" | "warning" } | null;
  };
}
```

---

## Public brands — `/api/brands`

No auth. Active brands only.

| Method | Path | Notes |
|--------|------|-------|
| GET | `/` | `q?` (safe text), `page`, `limit` (≤200, default 60) → `{ brands[] (id, name, name_bn, slug, description, description_bn, tagline, image, products_count, updated_at), pagination }`, A–Z by `name` |
| GET | `/:slug` | `page`, `limit` (4–48, default 12), `sort?` → `{ brand, products, featured_products, sort, pagination }`. `brand` has `name_bn` / `description_bn` (optional Bangla, `null` when unset — the storefront falls back to English), `image` (logo), `banner`, the [showcase payload](#showcase-payload), `store` (linked active store or `null`), `review_summary`, `products_count` |
| GET | `/:slug/reviews` | Same query/response as `/api/shops/:slug/reviews`, over the brand's products |

**404** if the brand is missing or inactive.

---

## Sitemap entries — `/api/sitemap-entries`

No auth. `GET /` → `{ products, categories, stores, brands }`, each `[{ slug, updated_at }]`. Only active rows; stores and brands with `noindex` are left out. Used by the storefront `sitemap.xml`.

---

## Public content pages — `/api/pages`

No auth. `GET /:key` with `key` = `faq` | `terms` | `privacy` → `{ page }`:

```ts
page: {
  key: "faq" | "terms" | "privacy";
  is_published: boolean; noindex: boolean;
  seo_title: string | null; seo_description: string | null;
  content: FaqContent | TermsContent;   // privacy uses the TermsContent shape
  is_default: boolean;                  // true = no edits saved yet, built-in text
  updated_at: string | null;
}
```

Hidden categories, questions and sections (`enabled: false`) are removed; FAQ categories with no visible questions are dropped too. **404** for an unknown key or an unpublished page. Storefront cache tags: `pages`, `page:<key>`. Paths: `/faq`, `/terms`, `/privacy-policy`.

---

## Public categories — `/api/categories`

No auth. Active root categories with nested children for the storefront header mega-menu.

`GET /api/categories` → `{ categories: [{ id, name, name_bn, slug, icon, image, products_count, children: [{ id, name, name_bn, slug, products_count }] }] }`

`name_bn` is the optional Bangla name (`null` when not set). The slug is shared by both languages; Bangla shoppers see `name_bn` when it is set and `name` otherwise.

---

## Public home — `/api/home`

No auth. Used by the storefront home page (SSR fetch + cache tags).

| Method | Path | Notes |
|--------|------|--------|
| GET | `/hero` | Singleton hero + side promo → `{ hero: { main, side, updated_at } }`. The large left banner is now the **`hero_slider`** block in `/blocks`; `hero.main` is only the legacy fallback / first-run seed. `hero.side` is still live. |
| GET | `/blocks` | All CMS section JSON + hero → `{ blocks, hero }` (one round-trip) |

**`main`:** `eyebrow`, `headline`, `subtext`, `discount_percent`, `price_label`, `cta_label`, `cta_href`, `product_image`, `bg_image`  
**`side`:** `badge_label`, `offer_percent`, `offer_label`, `headline`, `discount_percent`, `cta_label`, `cta_href`, `product_image`, `bg_image`  

**`blocks` keys:** `welcome_modal`, `hero_slider`, `featured`, `deals_banner`, `product_groups`, `promo_slider`, `best_sellers`, `latest_products`, `deals_of_day`, `laptop_repair`, `top_brands` (seeded defaults; table `home_block_contents`).

Missing uploaded images → storefront falls back to built-in static art.

---

## Dashboard home hero — `/api/dashboard/home-hero`

Auth: Bearer **`super_admin`** or **`admin`**. Drives **Content → Home content → Hero banner**.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | Full hero for the editor |
| PATCH | `/` | Zod body · safe strings · optional discount percents (0–100) · `main_price_label` must use Taka (`৳`, `Tk`, `BDT`); `$`, `€`, `£`, `¥`, `USD`, `dollar` → 400 |
| POST | `/images/:slot` | Multipart field **`image`** · slots `main_product`\|`main_bg`\|`side_product`\|`side_bg` · max **1 MB** · always resized |
| POST | `/images/side_product/from-product` | JSON `{ product_id }` (digits). Uses that catalog product's thumbnail as the side product image: the photo is fitted inside the `heroSideProduct` box (440 × 480, 11:12) with a little margin, centred on a transparent canvas, then goes through the normal size check / resize / re-encode (WebP, ≤ 1 MB) and replaces (deletes) the previous side image. 404 unknown product · 400 `PRODUCT_HAS_NO_IMAGE` · 422 `PRODUCT_IMAGE_UNREADABLE`. No file upload. |

Table: `home_hero_banners` (id = 1).

---

## Dashboard home blocks — `/api/dashboard/home-blocks`

Auth: Bearer **`super_admin`** or **`admin`**. Drives **Content → Home content** and **Settings → Home → Other home sections** (super_admin).

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | `{ blocks, keys }` |
| GET | `/:key` | One block content |
| PATCH | `/:key` | Body `{ content: object }` · Zod per block · safe-input · **`promo_slider`** slides require unique image paths + storefront `cta_href` starting with `/` (legacy `/shop?product=slug` normalized to `/shop/slug`) |
| POST | `/:key/reset` | Restore seeded defaults |
| POST | `/:key/images` | Multipart field **`image`** · query/body **`field`** (dot path, e.g. `product_image` or `slides.0.image`; `__proto__` / `prototype` / `constructor` segments are rejected) · max **1 MB** · always resized · writes URL into block JSON |

**Hero slider (`hero_slider`):** `autoplay_ms` (2000–20000), `image_animation` (product image entrance: `slide` default | `zoom` | `rise` | `fade`) + `image_animation_ms` (300–2000, default 820), `text_animation` (copy entrance: `slide` default | `rise` | `fade`) + `text_animation_ms` (300–2000, default 620), `cursor_style` (`triangle` default | `arrow` | `ring` | `diamond` | `custom`; built-in SVGs are served by the storefront), `cursor_size` (`small` 24 px | `medium` 32 px default | `big` 48 px, built-in styles only), `cursor_image` (uploaded icon path used when `cursor_style` is `custom`; `""` = none; plain path/URL characters only), `cursor_hotspot` (`top_left` default | `center`, custom icon only). The old `transition` / `transition_ms` fields were removed: a slide change now swaps the slide and the image + text animate in (unknown keys are dropped on save). `slides[]` · 1–8: `eyebrow` (1–120), `headline` (2–200), `subtext` (≤300, optional), `discount_percent` (0–100 or `null`), `price_label` (≤40, optional, **Taka only**: `৳`, `Tk`, `BDT`; `$ € £ ¥`, `USD`, `dollar` → 400), `cta_label` (1–40), `cta_href` (storefront path starting with `/`, e.g. `/shop/{slug}`; absolute URLs rejected), `bg_image`, `product_image`, `product_image_alt`. Image uploads via `POST /:key/images?field=slides.N.product_image` (**880 × 700**, 5:4, transparent preferred) or `slides.N.bg_image` (**1600 × 700**, 16:7), or the single `cursor_image` (**48 × 48** square, transparent PNG, stored as PNG) · multipart field **`image`** · max **1 MB** · always resized. First run seeds slide 1 from the existing `home_hero_banners` main banner. Editable by `super_admin` and `admin`.

**Promo slider:** `bg_image`, `autoplay_ms` (2000–20000), `slides[]` (`price`, `tagline`, `highlight_text`, `sub_highlight`, `category_tag`, `title_line1`, `title_line2`, `cta_label`, `cta_href`, `image`, `image_alt`) · 1–8 slides.

**Deals of the day:** `title`, left promo (`left_badge`, `left_headline`, `left_cta_label`, `left_cta_href`, `left_image`, `left_bg`), `autoplay_ms` (2000–20000), `deal_ends_at` (ISO), `center_slides[]` (brand/title/subtitle/prices/rating/`main_image`/`thumb_image`/alt/href) · 1–8, `right_slides[]` (name/prices/rating/available/sold_out/`main_image`/`thumb_image`/alt/href) · 1–8. Image uploads enforce ratios: left product **13:12 ≥520×480**, left bg **~4:5 ≥720×920**, center main/thumb **4:3 ≥960×720 / ≥320×240**, right main/thumb **10:9 ≥800×720 / ≥240×216** · multipart field **`image`** · max **1 MB** · always resized.

**Welcome modal fields:** `badge_label`, `eyebrow`, `headline_before`, `discount_percent` (0–100), `headline_after`, `body`, `cta_label`, `cta_href`, `dismiss_label`, `countdown_seconds` (5–120), `product_image`, `bg_image`.

Dashboard UI: **Settings → Home → Welcome modal** (shadcn Form + Zod · image preview + file upload).

---

## Public search — `/api/search`

No auth. Powers the storefront header live search (debounced 300 ms on the client).

`GET /api/search/suggest?q=&limit=`

| Query | Rules |
|-------|-------|
| `q` | Required · 2–80 chars · safe-input guarded (rejects HTML/JS/PHP/SQL payloads) |
| `limit` | Optional product count · 1–10 · default 6 |

Matches products (name, SKU, brand), categories (name, slug), and active shops (name, slug).

**200** → `{ q, products: [{ id, name, slug, price, thumbnail, category, shop }], product_total, categories: [{ id, name, slug, parent, products_count }], shops: [{ id, name, slug, logo, products_count }] }`

**400** → `{ message, code: "INVALID_SEARCH" }`

---

## Public products — `/api/products`

No auth. Active products only (inactive / draft stay dashboard-only).

### `GET /api/products`

Query: `page`, `limit` (max 48), `q?`, `category?` (slug), `brand?` (slug), `brands?` (comma-separated slugs, max 20, combined with `brand`), `min_price?`, `max_price?`, `sort` (`default`|`price-asc`|`price-desc`|`name-asc`|`newest`).

**200** → `{ products, facets, pagination }`

Every public product (list, detail, related, wishlist, store / brand pages) also carries the optional Bangla text: `name_bn`, `short_description_bn`, `description_bn`, `category.name_bn`, `brand.name_bn`, `vendor.shop_name_bn` (`null` when unset). Bangla shoppers see each one when set and the English field otherwise. `q` also matches the Bangla product, brand and category names.

`facets.categories` / `facets.brands`: `{ id, label, count }[]`. Both also have `label_bn` (Bangla name or `null`).  
`facets.price`: `{ min, max }` — lowest / highest `price` of active products matching `q`, `category` and `brand` (not the whole catalog).

### `GET /api/products/price-range`

Price-slider bounds for the shop filters; the storefront refetches it when search, category or brands change.

Query: `q?` (≤ 120, safe-input checked), `category?` (slug), `brands?` (comma-separated slugs, max 20).

**200** → `{ min, max, count }` — `min` / `max` of active product `price`; all `0` when nothing matches. `Cache-Control: public, max-age=60`.  
**400** → `{ message, errors }` for an invalid slug or unsafe `q`.

### `GET /api/products/:idOrSlug`

Numeric id or product slug.

**200** → `{ product, related }`

`product`: public product detail + `gallery` media  
`related`: up to 8 active products from the same store (or category)

**404** if not found / not active.

---

## Product reviews — `/api/products/:idOrSlug/reviews`

Purchase-verified reviews. A review is only accepted when an order with `status: delivered` **and** `payment_status: paid` contains the product and belongs to the reviewer. A signed-in customer (`Authorization: Bearer`) is matched by account only — email/phone in the body are ignored. A guest is matched by checkout `customer_email` **or** `customer_phone`, and only against **guest** orders and reviews (`user_id` null), so knowing a registered customer's email does not let anyone review, edit or delete as them. Cash-on-delivery orders become `paid` when marked delivered. One review per customer per product (matched by email, phone, account or order); `(order_id, product_id)` is unique in the database.

`:idOrSlug` is the numeric id or slug of an **active** product (404 otherwise). The task spec's `/api/v1/products/:id/reviews*` paths map to these.

| Method | Path | Notes |
|--------|------|-------|
| GET | `/?page=&limit=&sort=` | Approved reviews only. `limit` ≤ 20, `sort`: `newest` (default) \| `highest` \| `lowest` → `{ summary: { average, count, breakdown: { "1".."5" } }, reviews, pagination }` |
| POST | `/check-eligibility` | JSON `{ email?, phone? }` (at least one unless signed in; phone accepts `017…` / `8801…` / `+8801…`) → `{ canReview: true, authorName }` (`authorName` is a short form of the order name, e.g. `Rahim K.`, used to prefill the review form; the order id is not returned) · `{ canReview: false, reason: "not_purchased", message }` · `{ canReview: false, reason: "already_reviewed", message, review }` where `review` is the caller's own review (public object + `status`) so they can edit or delete it · **10 requests / 10 min per IP** (429 `REVIEW_ELIGIBILITY_RATE_LIMITED`) |
| POST | `/` | **multipart/form-data**: `email?`, `phone?`, `author_name?` (2–80; defaults to the short order name, e.g. `Rahim K.`), `rating` (1–5), `title?` (≤ 150), `comment` (10–2000), `images` (0–4 files) → **201** `{ message, status, review }` · **403** `REVIEW_NOT_ELIGIBLE` with message `Only customers who purchased and received this product can leave a review.` · **409** `REVIEW_ALREADY_SUBMITTED` · **400** validation / upload errors · **5 submissions / hour per IP** (429 `REVIEW_SUBMIT_RATE_LIMITED`) |
| PATCH | `/:reviewId` | Author edits their own review. **multipart/form-data**: `email?`, `phone?` (proof of ownership; optional when signed in), `author_name?`, `rating`, `title?`, `comment`, `keep_images` (repeat or comma-separate the ids of existing photos to keep; others are deleted), `images` (new files; kept + new ≤ 4) → `{ message, status, review }` (own review object). An approved review goes back to `pending` when `REVIEWS_REQUIRE_APPROVAL=true`; `hidden` / `rejected` stay as staff left them. **403** `REVIEW_NOT_OWNER` when the contact/account doesn't own this review · **20 changes / hour per IP** (429 `REVIEW_MANAGE_RATE_LIMITED`) |
| DELETE | `/:reviewId` | Author permanently deletes their own review and its photos. JSON `{ email?, phone? }` (optional when signed in) → `{ message, id }` · **403** `REVIEW_NOT_OWNER` · shares the 20 / hour limit. The storefront confirms in a modal first. The buyer can write a new review afterwards. |

Review photos: field `images`, up to **4 × 2 MB**, JPEG / PNG / WebP / GIF, magic bytes checked, **always resized on the server** (fit inside 1200 × 1200, WebP) and re-checked against 2 MB after resize. Stored under `uploads/reviews/` as `medias` rows (`collection_name: review_images`, `mediable_type: ProductReview`).

New reviews are `approved` immediately unless `REVIEWS_REQUIRE_APPROVAL=true`, which queues them as `pending`.

Public review object:

```json
{
  "id": "1",
  "author_name": "Rahim Khan",
  "rating": 4,
  "title": "Solid tablet",
  "comment": "Great screen, battery lasts all day.",
  "images": [{ "id": "85", "url": "http://localhost:8001/uploads/reviews/….webp" }],
  "is_verified_purchase": true,
  "vendor_reply": "Thanks for your kind words!",
  "vendor_replied_at": "2026-10-01T08:33:16.000Z",
  "created_at": "2026-10-01T08:31:54.849Z"
}
```

`author_name` is the reviewer's full name (the storefront shows the first name and the full name on hover); email / phone are never public.

---

## Dashboard overview — `/api/dashboard/overview`

Auth: Bearer **`super_admin`** or **`admin`**.

`GET /?range=7|30|90` (default `30`, validated with Zod — anything else → 400) → `{ overview }`

| Field | Shape |
| --- | --- |
| `period_days`, `range` | Selected range and `{ from, to }` ISO timestamps (from = UTC midnight `range - 1` days ago) |
| `source` | `page_visits` (storefront beacon) or `sessions` (fallback when no visits yet) |
| `stats` | products, orders, staff_users, shops, customers, visits_30d, visits_7d, sessions_30d, pending_orders, pending_reviews, low_stock |
| `kpis` | `{ current, previous, change }` — revenue, orders, avg_order_value, page_views, visitors (distinct hashed IPs), conversion_rate (valid orders ÷ visitors × 100), new_customers. `previous` is the same-length period before; `change` is % (null when the previous value was 0) |
| `timeseries` | One row per day: `{ date, revenue, orders, page_views, visitors }` (missing days filled with 0) |
| `orders_by_status` | `{ status, count }[]` |
| `payment_methods` | `{ method, count, revenue }[]` |
| `devices` | `{ device, visits }[]` |
| `top_pages` / `top_referrers` | `{ path, visits }[]` (8) / `{ source, visits }[]` (6, referrer host or `Direct`) |
| `top_products` | `{ product_id, name, units, revenue }[]` (6) |
| `sales_by_category` | `{ category, revenue, units }[]` (7) |
| `catalog_status` | `{ status, count }[]` |
| `low_stock` | `{ id, name, sku, stock_qty, threshold }[]` — active / out-of-stock products at or below `low_stock_threshold` (default 5) |
| `recent_orders` | 6 latest: `{ id, order_number, status, payment_status, total, currency, placed_at, items, customer }` |
| `visitors_by_country` | Every country in range: `{ country, country_name, flag, visits, percent }[]` (`LO` = local network, `XX` = unknown) |

Revenue = order `total` excluding `cancelled` and `refunded` orders.

---

## CSRF — `/api/csrf`

### `GET /api/csrf`

Issues a signed CSRF token for auth forms. Sets cookie `rm_csrf` (`SameSite=Lax`; `Secure` in production) and returns:

```json
{ "csrfToken": "…", "expires_at": "2026-11-17T14:00:00.000Z" }
```

Send the same value as header `X-CSRF-Token` and/or body field `csrfToken` on protected POSTs. When the cookie is present it must match (double-submit). Server-to-server callers with app keys may send the signed body token alone (no cookie).

**403:** `CSRF_INVALID` / `CSRF_MISMATCH`.

Also required on storefront **Become a seller** mutating routes (`POST /api/seller-applications`, `/me/documents`, `/me/submit`).

## Customer auth — `/api/auth`

### `GET /api/auth/captcha-config`

Public. Whether Google reCAPTCHA is required on login/register (configured by super admin). Never includes the secret.

```json
{ "enabled": true, "version": "v2", "site_key": "6Lc…" }
```

When disabled or incomplete: `{ "enabled": false }`.

### `POST /api/auth/register`

Requires CSRF. Optional `captchaToken` when reCAPTCHA is enabled.

```json
{
  "first_name": "Ada",
  "last_name": "Lovelace",
  "email": "ada@example.com",
  "password": "secret123",
  "phone": "+8801...",
  "csrfToken": "…",
  "captchaToken": "…"
}
```

**201/200:** `{ message, accessToken, refreshToken, token, sessionId, user, claimed_orders }`

`phone` is normalized to E.164 (`01712345678` → `+8801712345678`). Register, login and Google login all return `claimed_orders`: the number of guest orders attached to the account because its **verified** email or phone matched (see *Guest orders & verification* below).

**400:** `CAPTCHA_REQUIRED` / `CAPTCHA_FAILED` when reCAPTCHA is enabled and the token is missing or rejected by Google siteverify (v3 also enforces `v3_min_score`).

### `POST /api/auth/login`

Requires CSRF. Optional `captchaToken` when reCAPTCHA is enabled.

```json
{ "email": "ada@example.com", "password": "secret123", "csrfToken": "…", "captchaToken": "…" }
```

Staff accounts must use dashboard login (not this endpoint).

**429:** `LOGIN_IP_RATE_LIMITED` (40 attempts / 15 min per network) or `LOGIN_ACCOUNT_RATE_LIMITED` (8 attempts / 15 min per account). Register is `REGISTER_IP_RATE_LIMITED` (10 / hour per network) and `REGISTER_ACCOUNT_RATE_LIMITED` (3 / hour per email). Refresh is `REFRESH_RATE_LIMITED` (60 / 15 min). Social login is `SOCIAL_LOGIN_RATE_LIMITED` (20 / 15 min).

### `POST /api/auth/google`

```json
{ "idToken": "...", "accessToken": "..." }
```

At least one of `idToken` / `accessToken`. Client ID comes from dashboard **Social login** settings (falls back to `GOOGLE_CLIENT_ID` until Google is saved there). Disabled → 403 `PROVIDER_DISABLED`.

### `GET /api/auth/social-providers`

Public. Which social buttons to render — enabled flags + public client IDs only (never secrets). Cached 30 s.

```json
{ "providers": { "google": { "enabled": true, "client_id": "…apps.googleusercontent.com" }, "facebook": { "enabled": false, "client_id": null }, "apple": { "enabled": false, "client_id": null } } }
```

### `POST /api/auth/facebook`

```json
{ "accessToken": "EAAB…" }
```

Facebook JS SDK user token. Verified server-side with `debug_token` using the App ID + App Secret from dashboard settings. Needs the `email` permission (403 `FACEBOOK_EMAIL_REQUIRED` otherwise).

### `POST /api/auth/apple`

```json
{ "idToken": "eyJ…", "firstName": "Ada", "lastName": "Lovelace" }
```

Sign in with Apple `id_token` (RS256, Apple JWKS; `aud` must equal the Services ID). `firstName` / `lastName` are optional — Apple only sends the name on first consent.

All three share account resolution: linked provider → sign in; same email on a password account → link (if that account's email was **never verified**, the provider proves ownership: the old password is cleared and its sessions are revoked, so whoever registered the address first cannot keep access); email linked to another provider → 409 `LINKED_TO_OTHER_PROVIDER`; staff → 403 `STAFF_USE_DASHBOARD`; otherwise create customer. `login_method` on `user_sessions` records `google` / `facebook` / `apple`.

### `POST /api/auth/refresh`

```json
{ "refreshToken": "..." }
```

Returns a new `accessToken` and the **same** `refreshToken` (customers only; see *Session revocation*). `401 SESSION_REVOKED` after logout.

### `POST /api/auth/logout`

No auth required. Body `{ "refreshToken"?: "..." }` and/or `Authorization: Bearer <accessToken>`. Revokes that session → `200 { message: "Signed out", revoked: boolean }` (always 200, so a stale client can still clear itself). Shares the refresh limit (60 / 15 min / IP).

### `GET /api/auth/me` — Bearer customer

### `PATCH /api/auth/me` — Bearer customer

Optional: `first_name`, `last_name`, `phone`, `gender` (`male`\|`female`\|`other`), `date_of_birth` (`YYYY-MM-DD`), `avatar_preset` (allowlisted SVG key or `null`).

Changing `phone` clears `phone_verified_at` (the new number must be verified again).
Setting `avatar_preset` clears the uploaded photo (`avatar_id`). Uploading an avatar clears `avatar_preset`.

### `POST /api/auth/me/password` — Bearer customer

Set or change the local password (safe-input validated).

| Field | Notes |
|-------|--------|
| `new_password` | Required · 8–128 chars |
| `confirm_password` | Required · must match `new_password` |
| `current_password` | Required when `has_password` is already true; omit when setting the first password on a Google/Facebook/Apple account |

Does **not** unlink social providers — email+password and Google (etc.) both stay available. Public user includes `has_password: boolean`.

### `POST /api/auth/me/avatar` — Bearer customer

Multipart field: **`avatar`** · max **5 MB** · JPEG/PNG/WebP/GIF · always resized on the server.

### Guest orders & verification — Bearer customer

Guest orders are attached to an account **only** through a verified contact:
`email_verified_at` + matching `orders.customer_email`, or `phone_verified_at` + matching `orders.customer_phone`.
Matching is checked on register / login / Google login and right after a successful verification.
Google sign-in marks the email as verified automatically.

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/api/auth/me/verification` | — | `{ email, email_verified, phone, phone_verified, pending_guest_orders: { email, phone }, phone_channels: { sms, whatsapp } }` |
| POST | `/api/auth/me/verify/email/send` | — | `{ message, expires_in, resend_in }` |
| POST | `/api/auth/me/verify/email/confirm` | `{ "code": "123456" }` | `{ message, user, claimed_orders }` |
| POST | `/api/auth/me/verify/phone/send` | `{ "phone"?: "01712345678", "via"?: "sms" \| "whatsapp" }` | `{ message, phone, via, expires_in, resend_in }` |
| POST | `/api/auth/me/verify/phone/confirm` | `{ "code": "123456" }` | `{ message, user, claimed_orders }` |

- Codes: 6 digits, stored hashed (HMAC-SHA256), valid **10 min**, max **5** wrong attempts.
- Resend cooldown **60 s** per channel (`429 RESEND_TOO_SOON`, `retry_after`).
- Per account or destination, per hour: **5** email codes, **3** phone codes (SMS and WhatsApp share the phone cap). `429 TOO_MANY_CODES`.
- Per network: email send 20/hour (`VERIFY_SEND_RATE_LIMITED`), phone send also 8/hour (`SMS_SEND_RATE_LIMITED`), confirm 40/hour (`VERIFY_CONFIRM_RATE_LIMITED`).
- Whole API process, per hour (env `EMAIL_MAX_PER_HOUR` 200, `SMS_MAX_PER_HOUR` 40, `WHATSAPP_MAX_PER_HOUR` 40), including dashboard test sends. Over the cap: `429 OUTBOUND_HOURLY_LIMIT`. Dashboard tests are also 1 per 30 s and 8 per staff user per hour (`TEST_TOO_SOON`, `TEST_HOURLY_LIMIT`).
- `phone/send` body is **strict** (unknown keys → 400). Without `phone` uses the profile number; with `phone`, the number is saved to the profile only after the code is confirmed (`409 PHONE_IN_USE` if another account owns it).
- `via` defaults to `sms` and must be exactly `"sms"` | `"whatsapp"`. `via: "whatsapp"` is accepted only when the WhatsApp gateway is ready (or shared local console fallback when neither gateway is configured). Otherwise `503 WHATSAPP_UNAVAILABLE` / `SMS_UNAVAILABLE`. Confirm is the same for both. `phone_channels` tells the storefront which buttons to show.
- Error codes: `ALREADY_VERIFIED`, `PHONE_REQUIRED`, `CODE_EXPIRED`, `INVALID_CODE` (+ `attempts_left`), `TOO_MANY_ATTEMPTS`, `SEND_FAILED`, `TARGET_CHANGED`, `NOT_ON_WHATSAPP`, `WHATSAPP_REJECTED`, `WHATSAPP_UNAVAILABLE`, `SMS_UNAVAILABLE`.
- Delivery: `SMTP_*` env for email; SMS gateway (dashboard or `SMS_*` env); WhatsApp gateway (dashboard or `WHATSAPP_*` env). Local Docker (`pnpm docker:db`): Mailpit on SMTP `127.0.0.1:1025` (UI `:8025`) and SMS catcher at `SMS_API_URL=http://127.0.0.1:8026/api/smsapi` (inbox `:8026`). In development without config, codes are logged to the backend console; in production a missing config returns `502 SEND_FAILED` / `503 *_UNAVAILABLE`.

---

## Become a seller — `/api/seller-applications`

Storefront onboarding (footer **Customer care → Become a seller** → `/become-seller`).

Mutating POSTs require **CSRF** (`X-CSRF-Token` and/or `csrfToken`, same as login — see `/api/csrf`).

| Method | Path | Auth | Notes |
|--------|------|------|--------|
| GET | `/terms` | Public | Partner fee/rent copy + staff authenticity checklist (no secrets) |
| GET | `/me` | Bearer customer/vendor | Current application + account verification flags |
| POST | `/` | Bearer customer + CSRF | Create/update **draft** shop fields (Zod + safe-input). Requires verified email **and** phone. Codes: `EMAIL_NOT_VERIFIED`, `PHONE_NOT_VERIFIED`, `ALREADY_SELLER`, `APPLICATION_PENDING`, `APPLICATION_LOCKED` |
| POST | `/me/documents` | Bearer customer + CSRF | Multipart field `document` + `doc_type` (`nid_front`\|`nid_back`\|`birth_certificate`\|`trade_license`\|`other`). JPEG/PNG/WebP/GIF · max **2 MB** · always resized (`sellerKyc`). Replaces same `doc_type`. Rate limit 30/hour/user |
| GET | `/me/documents/:docId/file` | Bearer owner | Streams the KYC image (`Cache-Control: private, no-store`). **Not** available under public `/uploads` |
| POST | `/me/submit` | Bearer customer + CSRF | Body `{ accept_fee_terms: true }`. Needs shop name + identity docs (NID front+back **or** birth certificate) + fee terms. Optimistic lock on `draft`/`rejected`. Optional paid KYC stub when Settings → KYC is `paid_api`. Rate limit 10/hour/user |

**Identity docs:** NID front+back together, or a birth certificate alone. Trade license is optional.

**Privacy:** `seller_kyc` files are `is_public: false`. Direct `GET /uploads/seller-kyc/*` returns **404**. Clients must use the authenticated file routes (customer owner or admin/super_admin). Draft save is rate-limited 20/hour/user. Only **`customer`** role may apply.

### How staff check whether a document is “real”

The API **does not** cryptographically prove a Bangladesh NID or birth certificate is authentic unless a paid KYC provider is connected. Default mode is **staff review**.

Before **admin / super_admin** approve (`POST /api/dashboard/seller-applications/:id/review`), they must tick the checklist returned as `staff_checklist`:

1. Image is sharp and fully readable (no heavy blur or crop).
2. Name on the document matches the applicant / shop name.
3. If NID: number looks like a BD NID (10 or 17 digits) and both sides match.
4. If birth certificate: official seal/header visible; details consistent.
5. No obvious photoshop / mismatched fonts / copy-paste artifacts.
6. Document does not appear expired (when dates are visible).

**Paid KYC (optional):** Settings → Integrations → KYC (`mode: paid_api`, provider e.g. `porichoy`, encrypted API key). When enabled on submit, `verifyIdentityWithProvider` runs (stub until HTTP wiring ships). Failures → `502 KYC_PROVIDER_FAILED`. Provider results are **advisory**; staff still approve or reject.

### Dashboard queue — `/api/dashboard/seller-applications`

Roles: **`super_admin` \| `admin` only**.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | `?status=&q=&page=&limit=` · `{ applications, pagination, staff_checklist }` |
| GET | `/documents/:docId/file` | Streams KYC image for staff review (auth-only) |
| GET | `/:id` | Detail + documents (`file_url` points at the staff file route) |
| POST | `/:id/review` | Body `{ action: "approve"\|"reject", rejection_reason?, activate_shop?, staff_checklist_confirmed? }` · reject requires reason · approve requires `staff_checklist_confirmed: true` + identity docs · optimistic lock · creates `Vendor` + owner `VendorMember`, promotes `customer` → `vendor`, default fee `commission` 3% · `activate_shop: true` → store `active`, else `pending` · 409 `ALREADY_REVIEWED` on double review · 400 `CHECKLIST_REQUIRED` if checklist not confirmed |

---

## Support — live chat, tickets, contact channels

Four channels: **live chat**, **support tickets**, **email**, **phone / WhatsApp**. Customers (storefront `/account/support`) and vendors (dashboard `/support/tickets`) choose a channel; staff answer from the dashboard inbox in **tiers** (RBAC matrix): `moderator` = tier 1, `admin` = tier 2, `super_admin` = tier 3 (final appeal). Messages are plain text (Zod + safe-input), max **4000** chars; no file uploads.

**Live chat is polling, not sockets** (Passenger host): clients call `GET …/tickets/:id?after=<lastMessageId>` every few seconds. A chat is a ticket with `channel: "live_chat"`; one open chat per account.

### Requester API — `/api/support`

| Method | Path | Auth | Notes |
|--------|------|------|--------|
| GET | `/channels` | Public | `{ channels: { live_chat, ticket, email, phone, whatsapp }, hours_text, response_time_text }` — only enabled channels carry contact details (`address` / `number` / WhatsApp `url`) |
| GET | `/unread-count` | Bearer `customer` \| `vendor` | `{ unread_count }` tickets with a new staff reply |
| GET | `/tickets` | same | `?status=all\|active\|open\|in_progress\|waiting_requester\|resolved\|closed&channel=live_chat\|ticket&page=&limit=` → `{ tickets, counts, unread_count, pagination }`. Vendors also see tickets of their store teammates |
| POST | `/tickets` | same | Body `{ channel, category, priority?, subject?, message, order_number? }`. `subject` required for `ticket` (5–150 chars). `category` per role — customer: `order_issue, dispute, refund, payment, shipping, product, account, technical, other`; vendor: `order_issue, dispute, payout, product, store, account, technical, other`. `order_number` must be the shopper's own order (vendor: an order containing the store's products). Live chat with an open chat appends to it (`200`, `existing: true`); otherwise `201`. Rate limit 8/hour/user. Errors: `403 SUPPORT_CHANNEL_DISABLED`, `409 SUPPORT_TICKET_LIMIT` (10 open tickets) |
| GET | `/tickets/:id` | same | `?after=<messageId>` → `{ ticket, messages }` (internal notes never returned). Clears the unread flag |
| POST | `/tickets/:id/messages` | same | Body `{ body }`. Replying to a `resolved` / `waiting_requester` ticket re-opens it. `409 SUPPORT_TICKET_CLOSED`. Rate limit 40 / 10 min / user |
| POST | `/tickets/:id/close` | same | Requester closes the conversation (UI confirms first). `409` if already closed |

### Staff inbox — `/api/dashboard/support`

Roles: **`super_admin` \| `admin` \| `moderator`**. **Moderators and admins see and work only their own tier** (others get `404`); the **super admin sees every ticket of every tier** (list, detail, `tier=` filter) without changing anything — reading a lower tier's ticket does not clear its unread flag, and his unread badge / `summary.unread` count only tier 3. He may reply to or change a lower tier's ticket only by choosing to step in (`permissions.stepping_in`): his first reply leaves an internal note for that tier, and it does not take over the assignment or its unread flag; he cannot escalate. Normal flow: every new request starts with a **moderator** (tier 1); an **admin** only gets a ticket after a moderator escalates it (tier 2); the **super admin** only gets it after an admin escalates it (tier 3). Moderators cannot escalate straight to the super admin, and nobody can escalate from tier 3. Escalating moves the ticket out of the escalator's queue (`403 SUPPORT_TIER_TOO_LOW` if it changed meanwhile). New-ticket notifications go to moderators only; escalation notifications go to the next role only.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | `?status=&channel=&category=&priority=&tier=&requester=customer\|vendor&assigned=all\|me\|unassigned&unread=1&q=&page=&limit=` → `{ tickets, counts, summary { unread, open_live_chats, unassigned }, tier, all_tiers (true for super_admin), pagination }` |
| GET | `/unread-count` | `{ unread_count }` for the sidebar badge |
| GET | `/:id` | `?after=<messageId>` → `{ ticket, messages (incl. internal notes), permissions { can_act, can_reply, can_escalate, next_tier, own_tier, stepping_in } }` |
| POST | `/:id/messages` | Body `{ body, internal? }`. Public reply moves the ticket to `waiting_requester` (chat: `in_progress`), self-assigns, notifies vendor requesters. `internal: true` = staff-only note |
| PATCH | `/:id` | Body `{ status?, priority?, assign?: "me"\|"none" }`. Guarded on current tier → `409 SUPPORT_TICKET_CHANGED` |
| POST | `/:id/escalate` | Body `{ reason }`. Moves to the next tier (moderator → admin, admin → super_admin), unassigns, raises priority, notifies that tier. `409 SUPPORT_CANNOT_ESCALATE` for `super_admin` / closed tickets |
| GET | `/settings` | `super_admin` \| `admin` → `{ settings: { channels, hours_text, response_time_text, form, updated_at } }` |
| PATCH | `/settings` | `super_admin` \| `admin`. Body any of `live_chat_enabled, ticket_enabled, email_enabled, support_email, phone_enabled, support_phone, whatsapp_enabled, whatsapp_number, hours_text, response_time_text`. Enabling email / phone / WhatsApp needs its address / number |

Notifications (`/api/dashboard/notifications`): new ticket / chat → tier-1 staff (`support.ticket.new`, `support.chat.new`); escalation → next tier (`support.escalated`); requester reply → assignee (`support.reply`); staff reply / status / escalation → vendor requester.

---

## Store chat — customer ↔ store, WebSocket + online status

Shoppers chat in real time. **Chatting needs a login.** The server decides who answers when a chat starts:

- **A product is selected** (`product_id`, e.g. from the product page or the product picker) → the **store that sells it** (owner / helpers). A product with no active store goes to the moderators.
- **No product selected** → the **moderators** (platform "support" chat, `kind: "support"`, `store.id` = `"0"`, `vendor_id` NULL). Only moderators can read or answer these (`as=store` resolves to them when they have no store); store teams never see them.
- `store_slug` alone (the button on a store page) → that store.

**Who sees what on the store side (`as=store`).** A store's owner / helpers see their store's chats; moderators see the support chats; **`super_admin` and `admin` see every chat** (product, store and support) and can answer them. Their replies (and every reply in a support chat) are flagged **`staff: true`** — *website support* — so the shopper and the store see a "Niyenin support" badge instead of the store's name. For chats that are not their own store's, `chat.oversight` is `true`, `unread` is `0`, and opening the thread does **not** mark the team's messages read (so the owner keeps their unread badge). Admins' own-store chats behave like a normal team member's. Live events (`message`, `typing`, `read`) go to the store team **and** to every active super admin / admin, but only the store team counts for *online* status.

One chat per (store, customer) and one support chat per customer; a later start with a product re-points the chat's `product`, and — when the product is new to that chat — the shopper's first message carries a **product card** (`message.product`: `{ id, name, name_bn, slug, price, compare_at_price, thumbnail }`; no link text is stored). A shopper can bring up another product mid-chat with `POST /conversations/:id/messages` + `product_id` (see below); the chat's `product` follows the latest card. `chat.customer` carries `avatar` (uploaded photo) and `avatar_preset` (built-in avatar id). Messages are plain text (Zod + safe-input), max **2000** chars, no uploads. Everything is also available over plain HTTP, so screens fall back to polling when a host blocks WebSockets.

**Online status.** A store is *online* while any owner/helper has an open store-side WebSocket, or sent `POST /heartbeat` in the last ~75 s (fallback for hosts without sockets; the dashboard does this while open). `last_seen_at` is returned when offline. Presence is held in memory — run one API process, or add Redis pub/sub before scaling out.

REST — `/api/chat` (app keys required as for all `/api`):

| Method | Path | Auth | Notes |
|--------|------|------|--------|
| GET | `/support` | Public | `{ online, last_seen_at }` — are any moderators online (badge in the new-chat dialog) |
| GET | `/stores/:slug` | Public | `{ store, online, last_seen_at }` — drives the badge on the store page (rate limit 120/min) |
| POST | `/ws-ticket` | Bearer | Body `{ as: "customer"\|"store" }` → `{ ticket, path: "/ws/chat", expires_in: 60 }`. `as=store` needs a store membership or the `moderator` / `admin` / `super_admin` role (`403 NOT_STORE_MEMBER`) |
| POST | `/heartbeat` | Bearer, store member | Keeps the store online without sockets. Call every ~30 s |
| GET | `/unread-count` | Bearer | `?as=customer\|store` → `{ unread_count }` chats with unread messages. For a store owner `as=store` also counts unread messages from website support (direct messages, below) |
| GET | `/conversations` | Bearer | `?as=customer\|store&limit=` → `{ chats, unread_count }`; customer chats include `store.online` / `store.last_seen_at` |
| POST | `/conversations` | Bearer | Body `{ product_id?, store_slug?, message }` (see routing above). Starts or continues a chat (`201 { chat, message }`). `chat` has `kind: "store"\|"support"` and `product` (`{ id, name, name_bn, slug, thumbnail }` or null). `404 STORE_NOT_FOUND` / `PRODUCT_NOT_FOUND`, `400 OWN_STORE` / `PRODUCT_STORE_MISMATCH`. Rate limit 20/hour/user |
| GET | `/conversations/:id` | Bearer | `?as=&after=<messageId>` → `{ chat, messages }` (last 100, or newer than `after`). Marks the viewer's side read; `404` if not a participant |
| GET | `/direct/targets` | Bearer, `super_admin` / `admin` | `?q=` (≥ 2 chars, safe-input, ≤ 80) → `{ users: [{ id, name, email, phone, role, avatar, avatar_preset, store_name }] }` — active shoppers and store people matched by name, email, phone, username or shop name (max 12). `403 FORBIDDEN` for other roles |
| POST | `/direct` | Bearer, `super_admin` / `admin` | Body `{ user_id, message }` (Zod + safe-input, max 2000) → `201 { chat, message }`. Website support writes first: the message goes into that person's support chat (`vendor_id` NULL; created if missing, brought back if the shopper had deleted it), `message.staff = true`, the target's unread goes up and live events are pushed. Store owners (`role: vendor`) also get a `store_chat` bell notification (`/chats?c=<id>`). `403 FORBIDDEN`, `400 OWN_ACCOUNT`, `404 USER_NOT_FOUND` (only active `customer` / `vendor` users). Rate limit 60 / 5 min / user. A store owner reads and answers it with `?as=customer` (dashboard: Customer chats → *Niyenin support*); in support chats the shopper's side also receives events on a store-side socket |
| DELETE | `/conversations/:id` | Bearer (the shopper) | `200 { message }`. The shopper's copy is hidden (`store_chats.customer_deleted_at`): the chat leaves their list, `GET`/`POST` on it return `404`, and they never see anything sent before the deletion. A new message (from either side) brings it back showing only what is newer. For admins the chat is **closed** while it is hidden: `chat.closed` / `chat.closed_at` (every chat payload), `POST …/messages?as=store` returns `409 CHAT_CLOSED`, and the store team and staff get a live `{ "type": "closed", "chat_id" }` event on deletion. The shopper writing again (or website support via `POST /direct`) reopens it. Closed chats (`store_chats.closed`, cleared by the next message) are only visible to `admin` / `super_admin`: the store team and moderators no longer list them and get `404` on open (`as=store`); admins and the export keep the full history until retention removes it. Store owners can delete their website-support chats the same way (`as=customer` side). Rate limit 60 / 5 min / user |
| POST | `/conversations/:id/messages` | Bearer | `?as=` + body `{ body, product_id? }` → `201 { message }`. `product_id` (digits, shoppers only) shows that product as a card in the message and re-points `chat.product`: `404 PRODUCT_NOT_FOUND`, `400 PRODUCT_STORE_MISMATCH` (store chats accept only that store's products; support chats any active product), `400 PRODUCT_NOT_ALLOWED` (store side). Every message in `GET`/events has `product` (card or `null`); `body` may be empty for a card-only message. Rate limit 60 / 5 min / user. Offline stores get a `store_chat` notification (`/chats?c=<id>`) |

### Chat data — `/api/dashboard/chat-data` (`super_admin` and `admin`; role re-checked in the DB. Only `super_admin` may `PATCH` / `POST /purge`, others get `403`)

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | `{ can_configure (true for super_admin), held_count (deleted chats waiting), retention_months (null = off), options: [1,2,3,6], last_purge_at, last_purge_count, due_count (deleted chats past the period), totals: { chats, messages } }` |
| PATCH | `/` | Body `{ retention_months: null \| 1 \| 2 \| 3 \| 6 }` (Zod, `400` otherwise). Saves the automatic clean-up setting and returns the same payload + `message` |
| POST | `/purge` | Runs the clean-up now → `{ message, deleted, … }`. `409 RETENTION_OFF` while retention is off |
| GET | `/export?format=json\|csv` | Streams a backup of **every chat** (including ones shoppers deleted) with each shopper's `name`, `email`, `phone`, store, product name + URL and all messages, for review / training. Messages with a product card list it too (`product` in JSON; `message_product` + `message_product_url` in CSV). JSON: `{ exported_at, chats: [{ chat_id, kind, store, product, customer: { id, name, role, email, phone }, created_at, last_message_at, deleted_by_customer_at, messages: [{ id, sender, body, sent_at }] }] }` (`sender` is `customer`, `store` or `website_support`). CSV: one row per message (UTF-8 BOM, formula-looking cells prefixed with `'`). `Content-Disposition: attachment`, `Cache-Control: no-store` |

Retention: a chat that its shopper / store owner **deleted** (`closed`) is removed for good (messages cascade) `retention_months` calendar months after the deletion, provided nobody wrote to it since. Chats nobody deleted are never removed automatically. `lib/chatRetention.ts` runs the clean-up 90 s after boot and then every 6 hours; setting `null` turns it off (default). Table `chat_settings` (id = 1).

WebSocket — `GET /ws/chat?ticket=<jwt>` (ticket lives 60 s; session tokens never go in the URL). Origin must be in `CORS_ORIGINS`. Max frame 2 KB, 40 frames / 10 s.

- Client → server: `{ "type": "watch", "vendor_id": "1" }` (customers; up to 10 stores — `"0"` = the support team — replies with current presence), `{ "type": "typing", "chat_id": "5" }`.
- Server → client: `{ "type": "ready" }`, `{ "type": "message", "chat_id", "message": { id, side, body, product, staff, created_at } }`, `{ "type": "read", "chat_id", "side" }`, `{ "type": "closed", "chat_id" }`, `{ "type": "typing", "chat_id", "side" }`, `{ "type": "presence", "vendor_id", "online", "last_seen_at" }`.

The storefront connects straight to the API host (`NEXT_PUBLIC_API_URL`, `http→ws`); the Next.js `/api/backend` proxy cannot upgrade sockets. The dashboard connects to its own origin locally (Vite proxies `/ws` to the API, `ws: true`) and, on Vercel, straight to the API host through `VITE_WS_URL`. The host must allow WebSocket upgrades (Passenger / some shared hosting does not — the apps then poll and use the heartbeat).

---

## Customer addresses — `/api/customer/addresses`

Auth: Bearer **`customer`**.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | `{ addresses: [...] }` |
| POST | `/` | Create |
| PATCH | `/:id` | Partial update |
| DELETE | `/:id` | Soft-delete |

**Body (create):**

| Field | Required | Notes |
|-------|----------|--------|
| `full_name` | yes | |
| `phone` | yes | |
| `line1` | yes | |
| `city` | yes | |
| `postal_code` | yes | |
| `label` | no | |
| `line2` | no | |
| `state` | no | |
| `country` | no | 2-letter, default `BD` |
| `type` | no | `shipping` \| `billing` \| `both` |
| `is_default_shipping` | no | boolean |
| `is_default_billing` | no | boolean |

---

## Customer orders — `/api/customer/orders`

Placing an order creates inbox notifications for `super_admin` / `admin` / `moderator`, plus vendors whose products are in the cart.

### `POST /api/customer/orders` — guest **or** Bearer customer

- **No `Authorization` header → guest checkout.** `email` is required; the order is stored with `user_id = null`, `customer_email`, and `customer_phone` (normalized billing phone).
- **Bearer customer →** linked to the account; `email` defaults to the account email.
- An invalid/expired Bearer token returns `401` (it does not fall back to guest). Staff tokens return `403 STAFF_CANNOT_ORDER`.
- `billing.phone` / `shipping.phone` must be a valid mobile number and are normalized to E.164 (`+8801712345678`).

```json
{
  "email": "ada@example.com",
  "items": [
    { "product_id": "12", "quantity": 2 }
  ],
  "billing": {
    "full_name": "Ada Lovelace",
    "phone": "01700000000",
    "line1": "12 Road",
    "city": "Dhaka",
    "postal_code": "1200",
    "country": "Bangladesh"
  },
  "payment_method": "cash_on_delivery",
  "notes": "",
  "coupon_code": "SAVE10"
}
```

`shipping_fee` in the body is **ignored** — shipping is always calculated on the server (see shipping rule below). `discount_amount` is no longer accepted and is stripped from the body.

**Pricing and stock**

- `items[].product_id` is required (numeric id). Prices and names come from the database; `name` / `unit_price` in the body are accepted for older clients but **ignored**.
- The same `product_id` sent twice is merged into one line.
- Every product must be active (from an active shop) with enough `stock_qty`, otherwise **`409 ITEM_UNAVAILABLE`** with `errors: { "<product_id>": "Only 2 of Widget left in stock." }` and no order is created.
- `coupon_code` (optional, `A-Z 0-9 _ -`, 3–32 chars, case-insensitive): the discount is computed on the server as a percentage of the items subtotal. An unknown code → **`400 COUPON_INVALID`** (`errors.coupon_code`) and no order is created.
- For a Bearer customer, the ordered products are removed from their saved cart (`/api/customer/cart`) in the same transaction.

`payment_method`: `sslcommerz` (bKash, Nagad, Rocket, cards via SSLCOMMERZ) | `cash_on_delivery`. Anything else → `400`.

**201** → `{ message, order: { id, order_number, kind, total, …, is_guest }, payment? }`

`kind` is `retail` for this endpoint.

### `POST /api/customer/orders/bulk` — wholesale (পাইকারি)

Same body, pricing, stock, coupon, and shipping rules as `POST /api/customer/orders`. The order is stored with `kind: "wholesale"`.

Bearer **customer** only. The account email and mobile number must both be verified (`email_verified_at` and `phone_verified_at`). The order is stored with that verified email and phone; `email` and `billing.phone` in the body are replaced.

- No token, or an invalid token → **401**.
- Staff token → **403** (insufficient permissions).
- Customer with an unverified email → **403 `EMAIL_NOT_VERIFIED`**.
- Customer with a missing or unverified phone → **403 `PHONE_NOT_VERIFIED`**.
- `items`: 1–100 lines (shop checkout stays at 50).
- `items[].quantity`: 1–5000 (shop checkout stays at 99). Stock is still enforced (`409 ITEM_UNAVAILABLE`).
- Prices, shipping, and the coupon discount come from the server. A client `shipping_fee` is ignored.
- The ordered products are removed from the customer's shop cart in the same transaction. The shop cart itself is unchanged for products that were not in this order.

**201** → same shape as shop checkout, with `order.kind: "wholesale"`.

`GET /api/customer/orders` includes `kind` (`retail` | `wholesale`) on each order. Dashboard order JSON includes it too.

**Online payment (`payment_method: "sslcommerz"`)**

- Rejected **before** the order is created with `400 GATEWAY_NOT_CONFIGURED` (no `SSLCZ_STORE_ID`) or `400 AMOUNT_OUT_OF_RANGE` (total must be ৳10 – ৳500,000).
- On success the response includes `payment: { gateway_url }` → redirect the browser there (SSLCOMMERZ hosted page: bKash, Nagad, Rocket, cards, net banking).
- If the gateway session could not be opened, the order still exists (unpaid) and the response has `payment: { gateway_url: null, error, code }` → send the user to `/checkout/result?status=failed` where they can retry.
- The order stays `payment_status: "unpaid"` until the payment is validated server-side (see [Payments](#payments--apipayments)).

### `POST /api/customer/orders/coupon` — no auth

Checks a coupon code before checkout so the storefront can show the discount. Body `{ code }`.

- **200** → `{ coupon: { code, percent } }` (e.g. `{ "code": "SAVE10", "percent": 10 }`).
- **404 `COUPON_INVALID`** for an unknown or malformed code.
- Rate limit `COUPON_CHECK`: 20 requests / 10 min per IP → **429 `COUPON_CHECK_RATE_LIMITED`**.
- Display only: the order endpoint re-checks the code and computes the discount itself.

### `POST /api/customer/orders/shipping-quote` — no auth

Body `{ items: [{ product_id, unit_price, quantity }] }` (max 50 items). Uses the same calculation as placing an order.

**200** → `{ shipping_fee, free_shipping_applied, default_fee, free_threshold, vendor_override }`

**Shipping rule**

- Each product's fee is its own `shipping_fee`, or the site `default_fee` when the product's value is `null`. `0` = free for that product.
- Items are grouped by store (`vendor_id`); each store charges the **highest** product fee in its group. The order fee is the sum across stores.
- If `free_threshold` is set and the items subtotal (before discount) is at or above it, the whole order ships free.

### `GET /api/customer/orders` — Bearer customer

Query: `page` (default 1), `limit` (1–50, default 10). Includes guest orders claimed after verification (`claimed_at` set).

**200** → `{ orders: [{ id, order_number, status, payment_status, payment_method, currency, total, placed_at, claimed_at, item_count, items[] }], pagination }`

---

## Customer wishlist — `/api/customer/wishlist`

Bearer **customer** only (guests get `401` → storefront sends them to `/login?next=…` and saves the product after sign-in). Only active products from active shops are listed / addable; products that later become hidden are skipped (not deleted). Max **200** items.

| Method | Path | Body | Response |
|--------|------|------|----------|
| `GET` | `/` | — | `{ items: [{ added_at, product }], count }` — `product` = public product object, newest first |
| `GET` | `/ids` | — | `{ product_ids: string[], count }` — for heart-button state |
| `POST` | `/` | `{ "product_id": "24" }` | `201` (new) / `200` (already saved) → `{ message, product_ids, count }` |
| `DELETE` | `/:productId` | — | `{ message, product_ids, count }` (idempotent) |

Errors: `400` validation (`product_id` must be a numeric id), `404 PRODUCT_NOT_FOUND` (missing / inactive product), `400 WISHLIST_FULL`.

---

## Customer cart — `/api/customer/cart`

Bearer **customer** only. Stored in `carts` / `cart_items`. Guests keep their cart in an encrypted httpOnly cookie on the storefront (`nyn_cart`, handled by the Next.js route `/api/cart`), priced through `POST /api/cart/resolve`; after login the storefront calls `POST /merge` and clears the cookie.

Lines are product-level (`variant_id` is always `null` for now). Max **50** lines, quantity **1–99**, and never more than `stock_qty`.

Every route returns the full cart:

```json
{
  "items": [
    {
      "product_id": "12", "variant_id": null, "name": "Widget", "slug": "widget",
      "image": "/uploads/products/a.webp", "alt": "Widget",
      "unit_price": 500, "compare_at_price": 650, "stock_qty": 8, "available": true,
      "quantity": 2, "selected": true, "line_total": 1000
    }
  ],
  "count": 2,
  "selected_count": 2,
  "selected_subtotal": 1000
}
```

Hidden or deleted products are dropped from the response; out-of-stock ones stay with `available: false` and are not counted in `selected_*`.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| `GET` | `/` | — | Newest line first |
| `POST` | `/items` | `{ "product_id": "12", "quantity": 1 }` | `201`. Adds to the existing quantity when the product is already in the cart |
| `PATCH` | `/items/:productId` | `{ "quantity"?: 3, "selected"?: false }` | At least one field. `404 NOT_IN_CART` |
| `DELETE` | `/items/:productId` | — | Idempotent |
| `PATCH` | `/selection` | `{ "selected": true, "product_ids"?: ["12"] }` | Without `product_ids` applies to every line |
| `POST` | `/merge` | `{ "items": [{ "product_id": "12", "quantity": 2, "selected": true }] }` | Guest cart → account cart; quantities add up. Unavailable products are skipped |
| `DELETE` | `/` | — | Empties the cart |

Errors: `400` validation (including product ids above the BIGINT range), `404 PRODUCT_NOT_FOUND`, `409 OUT_OF_STOCK`, `409 STOCK_LIMIT` (the line already holds all available stock, capped at 99), `400 CART_FULL` (50 different products).

Quantities are clamped to stock. Concurrent adds for the same cart are serialized, so repeated clicks never create duplicate lines.

### `POST /api/cart/resolve` — no auth

Body `{ "items": [{ "product_id": "12", "quantity": 2, "selected": true }] }` (max 50). Returns the same cart object as above, priced from the database. Used by the storefront for guest carts.

---

## Payments — `/api/payments`

SSLCOMMERZ hosted checkout (`lib/sslcommerz.ts`). Env: `SSLCZ_STORE_ID`, `SSLCZ_STORE_PASSWORD`, `SSLCZ_IS_LIVE` (`true` → `securepay.sslcommerz.com`, else sandbox), `PUBLIC_API_URL` (callback base, must be publicly reachable for IPN), `FRONTEND_URL` (result redirect).

Every attempt creates a new `payments` row (`provider: "sslcommerz"`, `transaction_id` = `{order_number}-{8 hex}`, max 30 chars). A payment is **only** marked paid after the server calls the SSLCOMMERZ validation API and checks `status ∈ {VALID, VALIDATED}`, matching `tran_id`, `currency_amount` and `currency_type` (BDT). `risk_level = 1` → payment `under_review`, order stays unpaid for manual review. Settling is idempotent (callback + IPN may both arrive). Paid → order `payment_status: "paid"`, `status: pending → confirmed`.

The callback routes are called by the **gateway / customer browser**, not by your frontend code. Body: `application/x-www-form-urlencoded` (`tran_id`, `val_id`, `status`, `error`, … — extra fields ignored).

| Method | Path | Behaviour |
|--------|------|-----------|
| `POST` | `/sslcommerz/success` | Validates + settles, then `303` → `{FRONTEND_URL}/checkout/result?status=success\|review\|failed&order=…` |
| `POST` | `/sslcommerz/fail` | Marks attempt failed → `303 …?status=failed&order=…` |
| `POST` | `/sslcommerz/cancel` | Marks attempt failed → `303 …?status=cancelled&order=…` |
| `POST` | `/sslcommerz/ipn` | Server-to-server; validates + settles (or marks unpaid). Responds `200 OK` (`400 INVALID` on malformed body). |

### `POST /api/payments/sslcommerz/retry` — guest **or** Bearer customer

Start a new payment attempt for an unpaid online order (after fail / cancel).

```json
{ "order_number": "NIY-20260929-4821", "email": "ada@example.com" }
```

- `email` is required for guests (must equal the order's `customer_email`); logged-in owners may omit it.
- **200** → `{ gateway_url, order_number }`
- **404 `ORDER_NOT_FOUND`** — no match (same response for "wrong email" to avoid leaking orders).
- **400** `ALREADY_PAID` | `ORDER_CLOSED` | `AMOUNT_OUT_OF_RANGE` | `ADDRESS_MISSING` | `GATEWAY_NOT_CONFIGURED`; **502** `GATEWAY_INIT_FAILED`.

---

## Dashboard notifications — `/api/dashboard/notifications`

Auth: Bearer **staff**. Each staff user only sees their own inbox. Unread count drives the header bell badge; remove or mark-read decreases it.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/unread-count` | `{ unread_count }` |
| GET | `/?page=&limit=&unread=` | List + `unread_count` |
| POST | `/read-all` | Mark all read |
| PATCH | `/:id/read` | Mark one read |
| DELETE | `/:id` | Remove (badge decreases if unread) |

Notification `data.link` is a dashboard path (e.g. `/orders/12`).

---

## Dashboard orders — `/api/dashboard/orders`

Auth: Bearer **staff**. Vendors only see orders that include their products and cannot change them; status / tracking / bulk routes need `super_admin`, `admin` or `moderator`.

**Vendor view** (list, detail and CSV export): `items` holds only the vendor's own lines (`item_count` matches), `customer.email` / `customer.phone` are `null`, address `phone` is `null` and `line1` / `line2` are blank (city / state / country stay), payment `transaction_id` is `null`, and `settlements` only lists their stores. Order totals are unchanged.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/?page=&limit=&status=&q=&payment_status=&payment_method=` | List (`limit` ≤ 100). Returns `orders`, `pagination`, `summary` (counts per status for everything you can see — KPI cards) and `status_counts` (same, narrowed by `q` / payment filters) |
| GET | `/export?status=&q=&payment_status=&payment_method=` | `text/csv` (UTF-8 BOM) of the filtered list, newest first, max 5000 rows · cells starting with `= + - @` are prefixed with `'` |
| GET | `/:id` | Detail: addresses, items with `thumbnail` + `vendor { id, shop_name, slug }`, last 10 `payments` (incl. SSLCOMMERZ `card_type`), `settlements[]` (per-store fee split — see below), plus `next_statuses` |
| PATCH | `/:id/status` | `{ status, courier_name?, tracking_number? }` → `{ message, order, next_statuses }` · 409 `STATUS_UNCHANGED` / `INVALID_STATUS_TRANSITION` / `ORDER_CHANGED` |
| PATCH | `/:id/tracking` | `{ courier_name?, tracking_number? }` (max 80 chars each, `""`/`null` clears) |
| POST | `/bulk-status` | `{ ids: string[1..100], status }` → `{ message, updated: id[], skipped: [{ id, order_number, reason }] }` — each order follows the same transition rules |
| DELETE | `/:id` | **super_admin / admin only.** Permanently deletes the order with its items, addresses and payments → `{ message, id }` · 409 `ORDER_NOT_DELETABLE` (paid / refunded, or status not `pending` / `cancelled`) / `ORDER_CHANGED` |
| POST | `/bulk-delete` | **super_admin / admin only.** `{ ids: string[1..100] }` → `{ message, deleted: id[], skipped: [{ id, order_number, reason }] }` — same rules as `DELETE /:id` |

Deletion is meant for test / abandoned orders. The dashboard always asks for confirmation in a modal first.

Query filters:

- `status`: one status or a comma list (`confirmed,processing`); `all`/empty = any.
- `q` (≤ 100 chars, safe-input checked): order number (leading `#` ignored), customer / billing name, email, or phone — `017…`, `8801…` and `+8801…` all match.
- `payment_status`: `pending | paid | failed | refunded | partially_refunded | all`.
- `payment_method`: `cod` (cash on delivery) · `bkash | nagad | rocket | card | other` (wallet/card used on SSLCOMMERZ) · `online` (SSLCOMMERZ, not paid yet) · `all`.

Status transitions: `pending → confirmed | processing | shipped | cancelled`, `confirmed → pending | processing | shipped | cancelled`, `processing → confirmed | shipped | cancelled`, `shipped → processing | delivered | cancelled`, `delivered → refunded`; `cancelled` and `refunded` are final. Side effects: `shipped_at` is set on shipped/delivered, `delivered_at` on delivered (a pending **cash on delivery** payment becomes `paid`), `cancelled_at` on cancelled, and a paid order moved to `refunded` gets `payment_status: refunded`. Stock and money are not moved automatically.

Each order includes `is_guest`, `claimed_at`, `customer: { id | null, name, email, phone, avatar }`, `billing`, `payment_channel`, `courier_name`, `tracking_number`, `shipped_at`, `delivered_at`, `cancelled_at` — for guest orders `customer.id` is `null`, `name` comes from the billing address and `email`/`phone` from checkout. `payment_channel` is filled when an SSLCOMMERZ payment settles (from the gateway `card_type`).

**`settlements[]`** (written at checkout; snapshot so later store fee changes do not rewrite history):

| Field | Notes |
|-------|--------|
| `vendor_id` | Store id, or `null` for Niyenin platform lines |
| `shop_name` | Snapshot name at sale |
| `vendor` | `{ id, shop_name, slug } \| null` when linked |
| `subtotal` | That store’s product line totals (before discount share) |
| `discount_share` | Proportional coupon allocation |
| `commission_percent` | Copied from the store at sale (`100` for platform lines) |
| `platform_fee` | `round((subtotal − discount_share) × percent / 100)` — product subtotal only, not shipping |
| `vendor_net` | Net after platform fee (`0` for platform lines) |

Staff see every store’s row. Vendors only see settlements for shops they belong to (`VendorMember`). Rent plans are not deducted per order (Phase 2).

---

## Dashboard reviews — `/api/dashboard/reviews`

Auth: Bearer **staff** (`super_admin`, `admin`, `moderator`, `vendor`). Vendors only see reviews on their own store's products (others return 404); they see the buyer's email / phone masked and no order number. Nobody can edit a review's rating or text. The task spec's `/api/v1/admin/reviews*` paths map to these.

| Method | Path | Who | Notes |
|--------|------|-----|-------|
| GET | `/?status=&flagged=&rating=&product_id=&q=&page=&limit=` | all | `status`: `all` (default) \| `pending` \| `approved` \| `hidden` \| `rejected` · `flagged`: `true`/`false` · `q` (≤ 120, safe-input) matches name, email, phone, title, comment, product name · `limit` ≤ 100 → `{ reviews, counts: { all, pending, approved, hidden, rejected }, pagination }` |
| PATCH | `/:id/status` | see below | `{ status }` → `{ message, review }` · 403 `REVIEW_STATUS_FORBIDDEN` · 409 `STATUS_UNCHANGED` / `REVIEW_CHANGED` |
| PATCH | `/:id/flag` | super_admin, admin, moderator | `{ flagged: boolean, reason? (≤ 255) }` — marks a review for an admin to look at |
| PATCH | `/:id/reply` | super_admin, admin, vendor | `{ reply }` (2–1000 chars, `""` removes it) — public merchant reply shown under the review |
| DELETE | `/:id` | **super_admin, admin** | Permanently deletes the review and its photos → `{ message, id }` |

Status rules:

- `super_admin` / `admin`: any status.
- `moderator`: `approved` or `hidden` only (cannot reject or delete).
- `vendor`: hide / show only (`approved` ↔ `hidden`); can't touch `pending` / `rejected` reviews, and can't re-show a review that staff hid.

Dashboard review object: public fields plus `status`, `author_name` (full), `author_email`, `author_phone`, `flagged`, `flagged_at`, `flag_reason`, `moderated_at`, `moderated_by { id, name, role }`, `product { id, name, slug, thumbnail_url, vendor }`, `order { id, order_number } | null`, `updated_at`.

---

## Dashboard auth — `/api/dashboard/auth`

### `POST /api/dashboard/auth/login`

Requires CSRF (`X-CSRF-Token` and/or `csrfToken`). Optional `captchaToken` when reCAPTCHA is enabled in Settings.

```json
{ "identifier": "admin@example.com", "password": "...", "csrfToken": "…", "captchaToken": "…" }
```

`identifier` may be email, phone, or username. Legacy keys `email` / `phone` / `username` also accepted.

**Success (no 2FA):** `{ message, accessToken, refreshToken, token, sessionId, home, user }`

**Authenticator challenge (only if the user already enabled 2FA):** `200` with `{ code: "TWO_FACTOR_REQUIRED", challengeToken, user: { id, email, first_name, role }, message }` — no session yet. Complete with `POST /login/2fa`.

**Forced setup (unused):** `TWO_FACTOR_SETUP_REQUIRED` is only returned when a role is listed in `TWO_FACTOR_REQUIRED_ROLES` (currently empty). Login enrollment is not forced for any staff role.

**Policy:** Authenticator is **optional** for every staff role. Enable or disable from Profile (`/2fa/setup` → confirm, or `/2fa/disable`). Once `two_factor_confirmed_at` is set, password login always challenges until disabled. Customers / storefront unchanged. Public user JSON includes `two_factor_enabled` and `two_factor_required` (always `false` today).

**429:** same login and refresh limits as the storefront (`LOGIN_IP_RATE_LIMITED`, `LOGIN_ACCOUNT_RATE_LIMITED`, `REFRESH_RATE_LIMITED`). The account key is `identifier`.

| Role | `home` |
|------|--------|
| `super_admin` | `/super-admin` |
| `admin` | `/admin` |
| `moderator` | `/moderator` |
| `vendor` | `/vendor` |

### `POST /api/dashboard/auth/login/2fa`

```json
{ "challengeToken": "...", "code": "123456" }
```

Or recovery: `{ "challengeToken": "...", "code": "XXXX-XXXX-XXXX", "recovery": true }`.

Rate-limited like login, plus **6 code attempts / 15 min per account**. On success returns the same session payload as password login (`accessToken`, `refreshToken`, `sessionId`, `home`, `user`). Codes: `TWO_FACTOR_CHALLENGE_EXPIRED`, `TWO_FACTOR_INVALID`, `TWO_FACTOR_NOT_ENABLED`.

### Staff authenticator (TOTP) — `/api/dashboard/auth/2fa/*`

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `POST` | `/2fa/setup` | Bearer staff **or** `setupToken` in body | Begin enroll — `{ secret, otpauth_url, setupToken, issuer, account }` (pending secret lives in the new `setupToken`, not the DB) |
| `POST` | `/2fa/confirm` | `setupToken` + `code` (Bearer optional) | Verify TOTP → encrypt secret, store hashed recovery codes, set `two_factor_confirmed_at`. Returns `{ recovery_codes }` once; from login setup also returns tokens |
| `GET` | `/2fa/status` | Bearer staff | `{ required, enabled, confirmed_at }` |
| `POST` | `/2fa/disable` | Bearer + `{ password, code, recovery? }` | Clears 2FA for any staff role (password + TOTP or recovery code) |
| `POST` | `/2fa/recovery-codes` | Bearer + `{ code }` (TOTP) | Regenerates 8 single-use codes; returns `{ recovery_codes }` once |

Secrets and recovery hashes are encrypted with `SETTINGS_ENCRYPTION_KEY` (`lib/secretBox.ts` + `lib/totp.ts`). Setup/challenge JWTs are short-lived (`~10m` / `~5m`) with a `purpose` claim.

### `POST /api/dashboard/auth/refresh`

```json
{ "refreshToken": "..." }
```

### `POST /api/dashboard/auth/logout`

Same contract as `POST /api/auth/logout`: body `{ "refreshToken"?: "..." }` and/or Bearer → revokes that session → `200 { message, revoked }`. The dashboard calls it from **Log out** before clearing local tokens.

### `GET /api/dashboard/auth/me` — STAFF

`{ user, home }`

### `PATCH /api/dashboard/auth/me` — STAFF

`first_name?`, `last_name?`, `username?`, `phone?`, `avatar_preset?` (allowlisted SVG key or `null`)

Setting `avatar_preset` clears the uploaded photo (`avatar_id`).

### `POST /api/dashboard/auth/me/avatar` — STAFF

Multipart field **`avatar`** · max **5 MB** · JPEG/PNG/WebP/GIF. Clears `avatar_preset`.

### `POST /api/dashboard/auth/change-password` — STAFF

```json
{
  "current_password": "...",
  "new_password": "...",
  "confirm_password": "..."
}
```

Signs out every other session of this user (the current one stays). 10 attempts / 15 min per user.

### Workspace gates

| Path | Roles |
|------|--------|
| `GET /api/dashboard/auth/workspace/super-admin` | `super_admin` |
| `GET /api/dashboard/auth/workspace/admin` | `admin`, `super_admin` |
| `GET /api/dashboard/auth/workspace/moderator` | `moderator`, `super_admin` |
| `GET /api/dashboard/auth/workspace/vendor` | `vendor`, `super_admin` |

---

## Public site settings — `/api/site-settings`

No auth. Used by the storefront for SEO / Open Graph and analytics pixels.

`GET /api/site-settings` → `{ settings }` with `site_name`, `site_title`, `site_description`, `keywords`, OG/Twitter fields, `og_image`, `favicon`, `login_logo`, `login_image` (storefront login / register side photo), nested `seo` (`title_template`, `noindex_site`, `google_site_verification`, `bing_site_verification`, `pages.{home,shop,stores,brands}.{title,description}`), nested `shop` (`default_view`, `products_per_page`, `pagination_mode` `pages`|`infinite`, `categories_visible`, `brands_visible`, `see_all_label`, `show_less_label`, `card_theme` `classic`|`minimal`|`elevated`|`soft`|`bold`, `card_price_format` and `page_price_format` — each `code` (`BDT 82,990`) | `tk` (`Tk 10,800`) | `symbol_after` (`24,999৳`) | `symbol_before` (`৳24,999`)), nested `shipping` (`default_fee`, `free_threshold`), nested `analytics` + `pixels` (`enabled` + `id`).

---

## Dashboard site settings — `/api/dashboard/site-settings`

Auth: Bearer **`super_admin`** only. Drives the main website title, SEO, Open Graph, shop catalog defaults, and tracking pixels.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | Full settings + flat tracker IDs for the form |
| PATCH | `/` | Zod body · SQL/PHP/JS-safe strings · tracker ID formats · `shop_default_view` · `shop_products_per_page` (4–48). SEO keys (`site_title`, `site_description`, `keywords`, `og_*`, `twitter_*`) are optional here: omitted → unchanged. They are edited on [`/api/dashboard/seo`](#dashboard-seo--apidashboardseo) |
| POST | `/og-image` | Multipart field **`image`** · max **1 MB** · always resized |
| POST | `/favicon` | Multipart field **`image`** · max **1 MB** · always resized |
| POST | `/login-logo` | Multipart field **`image`** · max **1 MB** · always resized |
| POST | `/login-image` | Multipart field **`image`** · max **1 MB** · always resized · left side of the storefront login and register pages |
| PATCH | `/chrome` | Header/footer contact + social URL fields, `social_*` must be an `http(s)` URL (`""` / `null` removes the icon; invalid → `400`), plus `social_order` (array of `facebook\|twitter\|youtube\|linkedin\|instagram`, no duplicates) — storefront icon order. Public `GET /api/site-settings` returns `chrome.social_order` (always the full list). Clears the public settings cache |
| POST | `/nav` | Create menu item (`header`\|`footer_find`\|`footer_care`\|`footer_sell`) |
| PATCH | `/nav/:id` | Update label/href/enabled |
| DELETE | `/nav/:id` | Delete menu item |
| PUT | `/nav/reorder` | Body `{ menu, ordered_ids[] }` · drag-drop positions |
| PATCH | `/home-sections/:id` | Enable/disable home section |
| PUT | `/home-sections/reorder` | Body `{ ordered_ids[] }` |
| GET | `/social-login` | Enabled flags + `has_client_id`, `has_client_secret`, `has_team_id`, `has_key_id`, `has_private_key` · credential values are **never** returned here |
| PATCH | `/social-login` | Body `{ google?, facebook?, apple? }` — see below |
| POST | `/social-login/reveal` | Body `{ password }` · current super admin's password · returns every credential (`client_id`, `team_id`, `key_id`, decrypted `client_secret` / `private_key`) · 5 wrong tries / 15 min → 429 `REVEAL_RATE_LIMITED` · logged to history |

**Social login** (table `social_login_providers`, secrets AES-256-GCM encrypted with `SETTINGS_ENCRYPTION_KEY` — required (32+ bytes) in production, falls back to `JWT_SECRET` only in development; changing the key makes stored secrets unreadable):

| Provider | Fields |
|----------|--------|
| `google` | `is_enabled`, `client_id` (OAuth Web client ID), `client_secret` (optional) |
| `facebook` | `is_enabled`, `client_id` (App ID), `client_secret` (App Secret — **required** to enable) |
| `apple` | `is_enabled`, `client_id` (Services ID), `team_id`, `key_id` (10 chars `A-Z0-9`), `private_key` (full `.p8` PEM) |

All credential fields (IDs and secrets): omit → keep stored value · `null` → remove · string → replace. Enabling without required credentials → 400 `SOCIAL_LOGIN_INCOMPLETE` with `errors["provider.field"]`. History logs "updated/removed" for every credential, never values.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/sms-gateway` | `{ active_provider, env_fallback, providers }` · per provider `is_active`, `has_api_key`, `has_sender_id`, `has_account_sid`, `ready` · values are **never** returned here |
| PATCH | `/sms-gateway` | Body `{ active_provider?, bulksmsbd?, alpha_sms?, ssl_wireless?, twilio? }` — see below |
| POST | `/sms-gateway/reveal` | Body `{ password }` · same re-auth + rate limit as social login (shared counter) · returns decrypted `api_key`, `sender_id`, `account_sid` · logged to history |
| POST | `/sms-gateway/test` | Body `{ phone }` (BD `01…` or E.164) · sends one real SMS via the saved active gateway · 1 per 30 s → 429 `TEST_TOO_SOON` · gateway error → 502 `SMS_TEST_FAILED` |

**SMS gateway** (table `sms_gateway_providers`, `api_key` AES-256-GCM encrypted with `SETTINGS_ENCRYPTION_KEY`). Used for phone verification codes. At most one active; `active_provider: null` → falls back to `SMS_PROVIDER` / `SMS_API_KEY` / `SMS_SENDER_ID` env, else console log (dev only — production throws).

| Provider | Fields (required to activate in **bold**) |
|----------|--------|
| `ssl_wireless` | **`api_key`** (API token), **`sender_id`** (SID) — `POST smsplus.sslwireless.com/api/v3/send-sms` |
| `alpha_sms` | **`api_key`**, `sender_id` (optional masking) — `POST api.sms.net.bd/sendsms` |
| `bulksmsbd` | **`api_key`**, **`sender_id`** — `GET bulksmsbd.net/api/smsapi` |
| `mim_sms` | **`account_sid`** (panel login email), **`api_key`**, **`sender_id`** (registered sender name) — `POST api.mimsms.com/api/SmsSending/SMS` |
| `twilio` | **`account_sid`** (`AC` + 32 hex), **`api_key`** (auth token), **`sender_id`** (`+E.164` From or `MG…` Messaging Service SID) |

Fields: omit → keep · `null` → remove · string → replace. Activating without required fields → 400 `SMS_GATEWAY_INCOMPLETE` with `errors["provider.field"]`. History action `sms_gateway_updated` logs "updated/removed", never values.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/whatsapp-gateway` | `{ active_provider, env_fallback, providers }` · per provider `is_active`, `has_access_token`, `has_phone_number_id`, `has_account_sid`, `has_template_name`, `template_language`, `api_version`, `template_button_param`, `ready` · secrets are **never** returned here |
| PATCH | `/whatsapp-gateway` | Body `{ active_provider?, meta_cloud?, twilio_whatsapp? }` — see below |
| POST | `/whatsapp-gateway/reveal` | Body `{ password }` · same re-auth + rate limit as SMS · returns decrypted credentials · logged to history |
| POST | `/whatsapp-gateway/test` | Body `{ phone }` · sends OTP template with code `000000` · 1 per 30 s → 429 `TEST_TOO_SOON` · gateway error → 502 `WHATSAPP_TEST_FAILED` |

**WhatsApp gateway** (table `whatsapp_gateway_providers`, `access_token` AES-256-GCM encrypted). Used when `POST /api/auth/me/verify/phone/send` has `via: "whatsapp"`. At most one active; `active_provider: null` → falls back to `WHATSAPP_PROVIDER` / `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` / `WHATSAPP_TEMPLATE_NAME` (+ optional `WHATSAPP_ACCOUNT_SID`, `WHATSAPP_TEMPLATE_LANGUAGE`, `WHATSAPP_API_VERSION`) env, else console log (dev only — production throws). OTP **must** use an approved AUTHENTICATION / Content template — free-form WhatsApp text cannot open a cold conversation.

| Provider | Fields (required to activate in **bold**) |
|----------|--------|
| `meta_cloud` | **`access_token`**, **`phone_number_id`**, **`template_name`**, `template_language` (default `en`), `api_version` (default `v21.0`), `account_sid` (optional WABA id), `template_button_param` (default `true` — URL/copy-code button param) — `POST graph.facebook.com/{version}/{phone_number_id}/messages` |
| `twilio_whatsapp` | **`access_token`** (auth token), **`phone_number_id`** (`whatsapp:+E.164` From), **`account_sid`**, **`template_name`** (Content SID `HX…`) — Twilio Messages API with `ContentSid` |

Fields: omit → keep · `null` → remove · string → replace. Activating without required fields → 400 `WHATSAPP_GATEWAY_INCOMPLETE`. History actions `whatsapp_gateway_updated` / `whatsapp_secrets_revealed`. Meta undeliverable / not-on-WhatsApp → `502 NOT_ON_WHATSAPP` on phone send.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/email-provider` | `{ active_provider, env_fallback, providers }` · per provider `host`, `port`, `secure`, `username`, `from_email`, `from_name`, `has_password`, `ready` · password is **never** returned here |
| PATCH | `/email-provider` | Body `{ active_provider?, gmail?, zoho?, sendgrid?, brevo?, mailgun?, smtp? }` — each `{ host?, port?, secure?, username?, password?, from_email?, from_name? }` |
| POST | `/email-provider/reveal` | Body `{ password }` · shared re-auth + rate limit · returns decrypted `password` per provider · logged to history |
| POST | `/email-provider/test` | Body `{ to }` · sends one real email via the saved active provider · 1 per 30 s → 429 `TEST_TOO_SOON` · SMTP error → 502 `EMAIL_TEST_FAILED` |

**Email provider** (table `email_providers`, `password` AES-256-GCM encrypted). Every preset sends over SMTP (nodemailer). At most one active; `active_provider: null` → falls back to `SMTP_*` env, else console log (dev only — production throws).

| Provider | Server | Required to activate |
|----------|--------|--------|
| `gmail` | `smtp.gmail.com:465` SSL | `username` (Gmail address, also the From), `password` (App password) |
| `zoho` | `smtp.zoho.com:465` SSL | `username` (mailbox, also the From), `password` |
| `sendgrid` | `smtp.sendgrid.net:587` · user `apikey` | `password` (API key), `from_email` (verified sender) |
| `brevo` | `smtp-relay.brevo.com:587` | `username` (SMTP login), `password` (SMTP key), `from_email` |
| `mailgun` | `smtp.mailgun.org:587` | `username`, `password`, `from_email` |
| `smtp` | custom `host` / `port` / `secure` | `host`, `port`, `from_email` (username/password optional) |

`host` / `port` / `secure` are stored for `smtp` only; `from_email` is ignored for Gmail/Zoho. `password`: omit → keep · `null` → remove · string → replace. Invalid/missing → 400 `EMAIL_PROVIDER_INCOMPLETE`. History action `email_provider_updated` logs plain fields and "updated/removed" for the password.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/payment-gateway` | `{ sslcommerz: { saved, is_enabled, is_live, has_store_id, has_store_password, ready, active_source, active_mode, env_fallback, callback_urls, callbacks_public } }` · store ID and password are **never** returned here (use `/reveal`) · history logs them only as `set`/`updated`/`removed` |
| PATCH | `/payment-gateway/sslcommerz` | Body `{ is_enabled?, is_live?, store_id?, store_password? }` · `store_id` letters/digits/`-`/`_` ≤100 · `store_password` printable ASCII 4–255 · omit → keep · `null` → remove · enabling without both → 400 `PAYMENT_GATEWAY_INCOMPLETE` · history `payment_gateway_updated` |
| POST | `/payment-gateway/reveal` | Body `{ password }` · shared re-auth + rate limit · returns `{ secrets: { sslcommerz: { store_id, store_password } } }` (password decrypted) · logged to history |
| POST | `/payment-gateway/sslcommerz/test` | Opens a ৳10 session with the saved credentials (even while disabled; `.env` if none saved) · nothing charged, no order created · 1 per 30 s → 429 `TEST_TOO_SOON` · rejected → 502 `PAYMENT_TEST_FAILED`, or 502 `PAYMENT_MODE_MISMATCH` + `detected_mode` when the credentials only work in the other mode (sandbox vs live) |

**Online payment** (table `payment_gateways`, `store_password` AES-256-GCM encrypted). Which credentials checkout uses:

- No saved row → `SSLCZ_STORE_ID` / `SSLCZ_STORE_PASSWORD` / `SSLCZ_IS_LIVE` from `.env`.
- Saved and enabled → the dashboard values (`.env` is ignored).
- Saved and disabled → online payment is **off**; placing an `sslcommerz` order returns 400 `GATEWAY_NOT_CONFIGURED`.

Callback URLs are built from `PUBLIC_API_URL` (not editable in the dashboard). While it points at localhost, SSLCOMMERZ cannot deliver IPN.

| Method | Path | Notes |
|--------|------|--------|
| GET | `/recaptcha` | `{ recaptcha: { is_enabled, version, site_key, has_site_key, has_secret_key, v3_min_score, ready, updated_at } }` · secret is **never** returned here |
| PATCH | `/recaptcha` | Body `{ is_enabled?, version?: "v2"\|"v3", site_key?, secret_key?, v3_min_score? }` · default version **v2** · omit → keep · `null` clears key · enabling without both keys → 400 `RECAPTCHA_INCOMPLETE` · history `recaptcha_updated` |
| GET | `/kyc` | `{ kyc: { mode, is_enabled, provider, has_api_key, api_base_url, ready, partner_terms, staff_checklist, updated_at } }` · API key never returned here |
| PATCH | `/kyc` | Body `{ mode?: "staff"\|"paid_api", is_enabled?, provider?, api_key?, api_base_url?, partner_terms? }` · paid + enabled without provider/key → 400 `KYC_INCOMPLETE` · history `kyc_settings_updated` |
| POST | `/kyc/reveal` | Body `{ password }` · returns decrypted `api_key` |
| POST | `/recaptcha/reveal` | Body `{ password }` · shared re-auth + rate limit · returns `{ secrets: { site_key, secret_key, version, v3_min_score } }` · history `recaptcha_secrets_revealed` |

**Google reCAPTCHA** (table `recaptcha_settings`, secret AES-256-GCM). When `is_enabled` and both keys are set, storefront login/register and dashboard password login require `captchaToken` (verified via Google `siteverify`). v3 also enforces `v3_min_score` (default `0.5`). Disabled → captcha optional (dev-friendly). Local only: `DEV_BYPASS_RECAPTCHA` / `pnpm auth:dev captcha off` skips captcha even if the DB flag is on (ignored in production). Staff 2FA login gate: `DEV_BYPASS_2FA` / `pnpm auth:dev 2fa off` (does not delete enrolled secrets).

| Method | Path | Notes |
|--------|------|--------|
| GET | `/shipping` | `{ shipping: { default_fee, free_threshold, vendor_override } }` |
| PATCH | `/shipping` | Body `{ default_fee?, free_threshold?, vendor_override? }` · `default_fee` 0–1,000,000 · `free_threshold` number or `null` (off) · history action `shipping_updated` |

**Shipping** (columns on `site_settings`): `shipping_default_fee` (default `60`) is used for products without their own fee. `shipping_vendor_override` (default `true`) lets vendors set a per-product `shipping_fee`; when `false`, fees sent by vendors are ignored (admins can always set it). See the shipping rule under [Customer orders](#customer-orders--apicustomerorders).

**Identity media:** `og_image`, `favicon`, `login_logo` (dashboard sign-in wordmark), `login_image` (storefront login / register side photo)  
**Chrome:** `topbar_email`, `topbar_phone`, `footer_blurb`, `footer_phone`, `footer_callout`, `social_*`, `social_order`  
**Menus:** table `site_nav_items` (associative to `site_settings`)  
**Home:** table `home_sections` (component keys + position + enabled)  
**Shop catalog:** `shop_default_view` (`grid4`|`grid3`|`grid2`|`list`, default `grid4`), `shop_products_per_page` (default `12`), `shop_pagination_mode` (`pages`|`infinite`, default `pages`), `shop_categories_visible` (default `5`), `shop_brands_visible` (default `6`), `shop_see_all_label` / `shop_show_less_label` (sidebar expand/collapse text), `shop_card_theme` (`classic`|`minimal`|`elevated`|`soft`|`bold`, default `classic` — storefront product card look, super_admin only; unknown stored values read back as `classic`), `shop_card_price_format` / `shop_page_price_format` (`code`|`tk`|`symbol_after`|`symbol_before`, default `code` — price look on product cards / on the single product page, super_admin only; unknown stored values read back as `code`)
**Analytics IDs:** Google Analytics (`G-…`), GTM (`GTM-…`), Hotjar, Plerdy
**Pixels:** Google Ads (`AW-…`), TikTok, LinkedIn, Twitter/X, Meta (Facebook)

Dashboard UI: `/settings/:tab` (shadcn Form + Zod), one page per tab — `identity`, `header`, `footer`, `home`, `shop`, `social`, `social-login`, `sms`, `whatsapp`, `email`, `payment`, `shipping`, `recaptcha`, `kyc`, `analytics`, `pixels`, `history`. `/settings` redirects to `identity`. Seller applications queue: `/support/seller-applications` (admin + super_admin).

---

## Dashboard SEO — `/api/dashboard/seo`

Auth: Bearer **`super_admin`** or **`admin`** (vendors / moderators → 403). One place for the storefront's global SEO. Every save is logged to `site_settings_histories` and refreshes the storefront cache (`site-settings` tag).

| Method | Path | Notes |
|--------|------|-------|
| GET | `/` | `{ seo }`: `site_name`, `site_title`, `site_description`, `keywords`, `seo_title_template`, `og_title`, `og_description`, `og_image`, `favicon`, `twitter_title`, `twitter_description`, `twitter_handle`, `google_site_verification`, `bing_site_verification`, `seo_noindex_site`, `seo_pages` |
| PATCH | `/` | Any subset of the fields above (not `og_image`/`favicon`/`site_name`). Omitted → unchanged; `""`/`null` → cleared. `seo_title_template` must contain `%s` · verification accepts the bare code or the whole `<meta>` tag (only the `content` is stored) · `seo_pages.{home,shop,stores,brands}.{title ≤70, description ≤170}` merge per page · `seo_noindex_site: true` blocks indexing of the whole storefront |
| GET | `/history` | Last 50 SEO-related history rows |
| POST | `/og-image` | Default share image · multipart field **`image`** · max **1 MB** · always resized on the server to fit 1200×630 |
| DELETE | `/og-image` | Remove the default share image (file + media row) |

---

## Dashboard content pages — `/api/dashboard/pages`

Auth: Bearer **`super_admin`** or **`admin`** (others → 403). Edits the storefront `/faq`, `/terms` and `/privacy-policy` pages. Until the first save, the built-in default content is returned (`is_default: true`). Saves are logged to `site_settings_histories` (`page_faq_updated`, `page_privacy_reset`, …) and refresh the storefront cache (`pages`, `page:<key>`). Validator: `src/validators/contentPage.ts`; safe-input guards on every string (HTML, script, PHP, JS and SQL-like text such as “select … from” on one line are rejected).

| Method | Path | Notes |
|--------|------|-------|
| GET | `/:key` | `key` = `faq` \| `terms` \| `privacy` → `{ page }` (same shape as the public one, but hidden items are included) |
| PATCH | `/:key` | Any of `is_published`, `noindex`, `seo_title` (≤70), `seo_description` (≤170), `content` (the **whole** body, validated per page). Omitted → unchanged; `""`/`null` clears SEO text. → `{ message, page }`. 400 includes `issues[] { path, message }` (e.g. `content.categories.0.items.2.answer`) |
| DELETE | `/:key` | **Reset to defaults** — deletes the saved row so the built-in content shows again. Cannot be undone. → `{ message, page }` |

**Shared blocks:** `hero { eyebrow ≤40, title 2–120, subtitle ≤300 }` · `contact_cta { enabled, title ≤80 (required when enabled), text ≤240, button_label ≤40, button_href }` — `button_href` is a site path (`/contact`), `https://` URL, `mailto:` or `tel:`. List `id`s are client-generated, `^[a-z0-9][a-z0-9-]{0,39}$`, unique within their list.

**`faq` content:** `hero`, `layout` (`accordion` | `grid`), `show_search`, `show_category_nav`, `expand_first`, `categories[]` (1–20) `{ id, title 2–80, description ≤200, enabled, items[] (≤50) { id, question 3–200, answer 1–3000, enabled } }`, `contact_cta`.

**`terms` / `privacy` content:** `hero`, `effective_date` (`YYYY-MM-DD` or `""`), `intro` ≤3000, `show_toc`, `numbered`, `sections[]` (1–50) `{ id, title 2–120, body 1–10000, enabled }`, `contact_cta`. Privacy defaults cover Facebook Login and data deletion for Meta App Review.

### Facebook data deletion callback

`POST /api/auth/facebook/data-deletion` — no app keys (Meta calls it). Body: `application/x-www-form-urlencoded` with `signed_request` (Zod: base64url `sig.payload`, max 8 KB). Verifies HMAC with the Facebook app secret from Dashboard → Social login. Unlinks or soft-deletes the matching customer, then returns `{ url, confirmation_code }` where `url` is the storefront privacy page with that code. Rate limit 60 / 15 min / IP.

**Text formatting** (answers, intro, section bodies): plain text only. A blank line starts a new paragraph; lines starting with `- ` become a bullet list.

---

## Dashboard users — `/api/dashboard/users`

Auth: Bearer **`super_admin`** only.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/` | List (`q`, `role`, `roles` csv, `status`, `page`, `limit`) |
| GET | `/reauth-method` | `{ method: "totp" \| "password" }` — which proof the signed-in super admin owes: `totp` when their own 2FA is on, else `password` |
| POST | `/` | **Create a user with email (and phone, if given) already verified — no OTP, no mail.** Body: `{ first_name, last_name, email, phone?, username?, password (8–128), role, status?: "active"\|"inactive", reauth }`. `409 USER_EXISTS` if email/phone/username is taken. `201 { message, user }` |
| POST | `/:id/verify` | **Mark email and/or phone verified without sending a code.** Body: `{ email?: true, phone?: true, reauth }` (at least one). `400 NO_PHONE` when verifying a phone the user does not have. Pending verification codes for those channels are consumed. `200 { message, user }` |
| GET | `/:id` | Detail |
| PATCH | `/:id` | Update profile/role/status |
| POST | `/:id/restrict` | Block: body `{ status: "inactive"\|"suspended"\|"banned", reason? }` |
| POST | `/:id/unblock` | Reactivate |
| DELETE | `/:id` | Soft-delete. The signed-in super admin cannot delete their own account. Deleting a super admin is refused when they are the last one (`code`: `CANNOT_DELETE_SELF` or `LAST_SUPER_ADMIN`). Orders stay. Their store, if any, is soft-deleted too. Email, username, and phone are released. |

List response: `{ users, pagination: { page, limit, total, totalPages } }`

**`reauth`** (required on `POST /` and `POST /:id/verify`): `{ code }` — current authenticator code or an unused recovery code — when the acting super admin has 2FA on; otherwise `{ password }` — their own login password. Failures return `400 REAUTH_CODE_REQUIRED` / `REAUTH_PASSWORD_REQUIRED` or `403 REAUTH_CODE_INVALID` / `REAUTH_PASSWORD_INVALID` (not 401, so the dashboard does not treat it as an expired session) with `method`. Both routes are limited to 20 attempts / 15 min per super admin (`USER_ADMIN_REAUTH_RATE_LIMITED`) and write an `[audit]` log line. Strings go through the safe-input guard.

---

## Dashboard shops — `/api/dashboard/shops`

Auth: Bearer **`super_admin`**, **`admin`**, **`moderator`**, or **`vendor`**.

Access uses **`VendorMember`** (not only `vendors.user_id`). Cap: **1 owner + 2 helpers** (3 members max). `vendors.user_id` remains the owner.

- **vendor:** shops where they are owner or helper (products/orders scoped the same way). Helpers can manage catalog/orders; only the **owner** can change store settings.
- **moderator:** list/read stores; assign/remove helpers. Cannot change fee plan, owner, or store settings.
- **admin:** reads every store and can override page design (showcase, logo, banner, share image) and manage helpers. Cannot create, delete, change status/owner, edit settings (`PATCH` settings), or clear history. Can **view** fee plan fields.
- **super_admin:** everything, including fee plan and owner transfer. Soft-delete is **super_admin** only.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/slug-preview?name=` | `{ slug, base }` · optional `exclude_id` (positive BIGINT, Zod) |
| GET | `/helper-candidates?q=&limit=` | Active `vendor`-role users not already on a store team · **super_admin / admin / moderator** |
| GET | `/` | List shops (elevated: all; vendor: member shops) |
| GET | `/me` | Current vendor’s primary shop (or `null`) |
| GET | `/:idOrSlug` | Detail (numeric id **or** slug) · includes fee fields + `members[]` |
| GET | `/:idOrSlug/members` | `{ members, limits: { max_members: 3, max_helpers: 2 } }` |
| POST | `/:idOrSlug/members` | Body `{ user_id }` · add helper · team managers only · 409 if cap / already on a team |
| DELETE | `/:idOrSlug/members/:userId` | Remove a **helper** (not the owner) · team managers only |
| GET | `/:idOrSlug/history` | Audit log |
| DELETE | `/:idOrSlug/history` | Clear audit log (DB delete) · super or owner |
| POST | `/` | Create (`shop_name`, `slug?`, `description?`, `search_tags?`, `shop_name_bn?`, `description_bn?`, `user_id?` required for super, `status?` — honoured for super_admin only; a vendor's new store is always `pending` until a super admin activates it) · partner default `commission` + `3%`; **super_admin owner** → `0%` · owner membership row · admin/moderator → 403 |
| PATCH | `/:idOrSlug` | Update settings (incl. Bangla, theme, `search_tags?`) · **super or owner**. Fee fields (**super_admin only**, partner stores): `fee_plan` (`commission`\|`rent`\|`both`), `commission_percent` (0–100), `rent_amount`, `rent_period` (`monthly`\|`yearly`). House stores owned by `super_admin` always stay `commission` / `0%`. Owner change via `user_id` is **super_admin** only |
| POST | `/:idOrSlug/logo` | Multipart **`logo`** · max **5 MB** · always resized |
| POST | `/:idOrSlug/banner` | Multipart **`banner`** · max **5 MB** · always resized |
| GET | `/:idOrSlug/showcase` | Page design for the editor: `shop_name`, `logo`, `banner`, `tagline`, `accent_color`, `seo_*`, `noindex`, `og_image`, full `showcase` (incl. disabled sections), `owned_by_actor` |
| PATCH | `/:idOrSlug/showcase` | Body: any of `tagline` (≤160), `accent_color` (`#RRGGBB`), `seo_title` (≤70), `seo_description` (≤170), `seo_keywords` (≤255), `noindex`, `showcase` (whole object, see below). Safe-input on every string. Logged as `showcase_updated` (admin edits noted as override) |
| POST | `/:idOrSlug/og-image` | Share image · multipart **`image`** · max **1 MB** · always resized on the server to fit 1200×630 |
| DELETE | `/:idOrSlug/og-image` | Remove the share image |
| DELETE | `/:idOrSlug` | Soft-delete (super only) |

**Fee plan validation:** `commission` / `both` require `commission_percent`; `rent` / `both` require `rent_amount` + `rent_period`. **House store** (owner role `super_admin`): no partner fee — API keeps `commission` at `0%` and clears rent. Rent on partner stores is shown for Phase 1 and is **not** deducted on checkout (no wallet/payout yet).

**`members[]` on shop:** `{ id, user_id, role: owner\|helper, user: { id, first_name, last_name, email, … } }`.

**`showcase` body** (validator `src/validators/showcase.ts`): `hero_style` (`banner`|`split`|`minimal`), `sections[] { key: featured|products|about|reviews|contact|policies, enabled }` (each key once, order = page order), `about` (≤5000), `contact { phone ≤40, email, address ≤300, hours ≤160 }`, `social { facebook, instagram, youtube, tiktok, x, website }` (https only; each network must use its own host, e.g. `instagram.com`; `website` any https host), `policies { shipping ≤3000, returns ≤3000 }`, `announcement { enabled, text ≤160 (required when enabled), link (site path like `/shop` or https URL), tone: brand|info|success|warning }`. Errors include `issues[] { path, message }`.

Store edits call the storefront's `POST /api/revalidate` (tags `stores`, `store:<slug>`) when `REVALIDATE_SECRET` is set.

**Bangla fields:** `shop_name_bn` (≤200) and `description_bn` (≤5000) are optional and safe-text checked; `""`/`null` clears them. The slug is shared by both languages, and the storefront falls back to the English text when they are empty.

**Shop object:** `id`, `user_id`, `logo_id`, `shop_name`, `shop_name_bn`, `slug`, `description`, `description_bn`, `search_tags` (comma-separated, for directory/header search), `status` (`pending`\|`active`\|…), `fee_plan`, `commission_percent`, `rent_amount`, `rent_period`, `members[]`, timestamps, `logo`, `user?` (owner — **dashboard only**; public `/api/shops` never returns owner identity).

Dashboard UI uses **`/stores/{slug}`** (not id).

---

## Dashboard site settings — history

`GET /api/dashboard/site-settings/history` — list audit rows (table `site_settings_histories`).  
`DELETE /api/dashboard/site-settings/history` — clear all history rows for the singleton settings.

Saves and OG image uploads append history with field diffs.

---

## Dashboard backups — `/api/dashboard/backups`

Auth: **`super_admin` only** (Bearer). Download and “run now” **re-check the user row in the DB** — the JWT role alone is not enough (`SUPER_ADMIN_REQUIRED` if the account is no longer an active super admin).

Each run writes a dated folder under `BACKUP_DIR` (default `backups/`):

| File | Contents |
|------|----------|
| `uploads-<stamp>.zip` | Local `uploads/` tree (`STORAGE_DRIVER=s3` may produce an empty or leftover-only ZIP) |
| `database-<stamp>.sql.zip` | Full MySQL dump as `database-<stamp>.sql` inside the ZIP (`mysqldump` when available, else Prisma fallback) |
| `manifest.json` | Sizes, method, storage driver, timestamps |

Stamp format: `YYYY-MM-DD_HHmm` (server local time). Developers can SSH/copy the same folder. Prefer system crontab + `pnpm backup -- --notify` on Passenger; set `BACKUP_ENABLED=true` for the in-process UTC cron (`BACKUP_CRON`, default `0 3 1 * *` = **1st of each month 03:00 UTC**). When the scheduled run finishes (success or failure), every **active super_admin** gets a dashboard inbox notification linking to `/settings/backups`. Manual `POST /run` does not send that notification. Old folders are pruned after `BACKUP_RETENTION_DAYS` (default 400 ≈ 13 months).

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | `{ backups[], config: { enabled, cron, retention_days, dir } }` |
| POST | `/run` | Create a backup now · `201` `{ message, backup }` · `409 BACKUP_IN_PROGRESS` |
| GET | `/:stamp/uploads` | ZIP download · stamp `YYYY-MM-DD_HHmm` + kind Zod · DB role re-verified |
| GET | `/:stamp/database` | SQL ZIP download · same |
| DELETE | `/:stamp` | Permanently deletes that backup folder (both ZIPs + manifest) · stamp Zod `YYYY-MM-DD_HHmm` · DB role re-verified · `200` `{ message, stamp }` · `404 BACKUP_NOT_FOUND` · `409 BACKUP_IN_PROGRESS` while a run holds the lock. The dashboard asks for confirmation first (cannot be undone). |

---

## Dashboard brands — `/api/dashboard/brands`

Auth: STAFF. Create/update/delete: **elevated** only. Vendors read **active** brands, plus any brand linked to their store.

**Linked store:** a super_admin/admin links a brand to one store (`brands.vendor_id`). That store's vendor can then edit the brand's **page** (showcase, logo, banner, share image) but never its name, slug, active state or order. Moderators manage the catalog fields but not the page.

Validators: `backend-api/src/validators/brand.ts`, `src/validators/showcase.ts` (Zod + SQL/PHP/JS injection guards)

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | `q?` (safe text), `active=true\|false\|all`, `page`, `limit`, `mine=1` (vendor only: brands linked to their store, any active state) |
| GET | `/slug-preview?name=` | `{ slug }` · name validated for injection |
| GET | `/:id` | `{ brand, permissions: { manage, assign_owner, showcase } }` |
| POST | `/` | elevated · Zod body |
| POST | `/:id/image` | Logo · elevated or linked vendor · multipart field **`image`** · max **1 MB** · always resized |
| PATCH | `/:id` | elevated · Zod partial |
| DELETE | `/:id` | elevated soft-delete |
| PATCH | `/:id/owner` | super_admin/admin · body `{ vendor_id: "12" \| null }` (`null` unlinks) |
| GET | `/:id/showcase` | super_admin/admin/linked vendor · same shape as the store showcase GET, plus `name`, `image`, `banner` |
| PATCH | `/:id/showcase` | super_admin/admin/linked vendor · same body as `PATCH /api/dashboard/shops/:idOrSlug/showcase` |
| POST | `/:id/banner` | Page banner · multipart field **`banner`** · max **5 MB** · always resized on the server to fit 1920×640 |
| DELETE | `/:id/banner` | Remove the banner |
| POST | `/:id/og-image` | Share image · multipart field **`image`** · max **1 MB** · always resized on the server to fit 1200×630 |
| DELETE | `/:id/og-image` | Remove the share image |

**Body:** `name` (2–120), `slug?` (kebab), `description?` (≤500 or null), `name_bn?` (Bangla name, ≤120, safe text; `""`/`null` clears), `description_bn?` (Bangla description, ≤500, safe text; `""`/`null` clears), `is_active?`, `sort_order?` (0–999999). The slug is shared by both languages.

**Brand object:** `id`, `name`, `name_bn`, `slug`, `description`, `description_bn`, `is_active`, `sort_order`, `image_id`, `image` (public media), `banner`, `tagline`, `vendor_id`, `vendor { id, shop_name, slug } | null`, timestamps, `products_count`.

Brand edits refresh the storefront (`brands`, `brand:<slug>` tags).

Create flow: JSON create first, then optional `POST .../image` with field `image`.

Dashboard UI: react-hook-form + shadcn Form + Zod (`dashboard/src/lib/validators/brand.ts`) + client image pre-check.

---

## Dashboard categories — `/api/dashboard/categories`

Auth: STAFF. Mutations + image: **elevated** only. Vendors list/get **active** categories only (for product picking).

Validators: `backend-api/src/validators/category.ts`  
Icon catalog: `backend-api/src/data/category-icons.json` (~185 names)

### List

`GET /api/dashboard/categories?q=&parent_id=&active=all&page=1&limit=50`

| Query | Type | Default |
|-------|------|---------|
| `q` | string ≤120 | — |
| `parent_id` | digits or omit | — |
| `active` | `true` \| `false` \| `all` | `all` |
| `page` | int ≥1 | `1` |
| `limit` | 1–100 | `50` |

```json
{
  "categories": [ /* Category */ ],
  "pagination": { "page": 1, "limit": 50, "total": 12, "pages": 1 },
  "permissions": { "export": true, "import": true }
}
```

`permissions` tells the UI which bulk tools to show (elevated roles only; vendors get both `false`).

### Icon library

`GET /api/dashboard/categories/icons`

```json
{
  "icons": [{ "name": "Smartphone", "label": "Phone", "group": "Electronics" }],
  "count": 185
}
```

Use `name` as `icon` on create/update. Must be an exact catalog name (PascalCase).

### Slug preview

`GET /api/dashboard/categories/slug-preview?name=Electronics` → `{ "slug": "electronics" }`

### Get one

`GET /api/dashboard/categories/:id` → `{ "category": { … } }`

### Create

`POST /api/dashboard/categories` — elevated

```json
{
  "name": "Electronics",
  "slug": "electronics",
  "description": "Phones, laptops, and more",
  "icon": "Smartphone",
  "parent_id": null,
  "is_active": true,
  "sort_order": 0
}
```

| Field | Required | Rules |
|-------|----------|--------|
| `name` | yes | 2–150 chars, safe text |
| `slug` | no | kebab-case `a-z0-9-` |
| `description` | no | ≤5000 or `null` |
| `name_bn` | no | Bangla name, ≤150 chars, safe text; `""`/`null` clears it. The storefront falls back to `name`. |
| `description_bn` | no | Bangla description, ≤5000, safe text; `""`/`null` clears it |
| `icon` | no | catalog name or `null` |
| `parent_id` | no | digit string or `null` |
| `is_active` | no | boolean (default true) |
| `sort_order` | no | 0–999999 |

**201:** `{ "message": "Category created", "category": { … } }`

### Update

`PATCH /api/dashboard/categories/:id` — elevated · same fields, all optional (at least one required).

### Delete

`DELETE /api/dashboard/categories/:id` — elevated · soft-delete.

### Cover image

`POST /api/dashboard/categories/:id/image` — elevated

| Item | Value |
|------|--------|
| Multipart field | **`image`** |
| Max size | **1 MB** |
| Types | JPEG, PNG, WebP, GIF |
| Server | Resize (max edge 1200) + re-encode via sharp |
| Storage | `uploads/products/` |

```bash
curl -X POST http://localhost:8001/api/dashboard/categories/1/image \
  -H "Authorization: Bearer $TOKEN" \
  -F "image=@cover.jpg"
```

Oversize: `{ "message": "Category image must be 1 MB or smaller", "code": "CATEGORY_IMAGE_TOO_LARGE" }`

`DELETE /api/dashboard/categories/:id/image` — elevated

Removes the cover photo (clears `image_id`, deletes the media row and file) so the category falls back to its `icon`. Returns `{ message, category }` with `image: null`. No-op if there is no cover. `409 CATEGORY_IMAGE_CHANGED` if the cover was replaced at the same time. The dashboard asks for confirmation first.

### Export / import (CSV or ZIP with images)

Elevated only (`super_admin`, `admin`, `moderator`); vendors get `403 { code: "INSUFFICIENT_ROLE" }`.
Code: `routes/dashboardCategoriesBulk.ts`, `lib/categoryCsv.ts`, `lib/zipArchive.ts`, `services/categoryImport.ts`, `validators/categoryBulk.ts`.

Columns (one row per category, UTF-8 with BOM, formula cells prefixed with `'`):

`Handle, Name, Parent, Description, Icon, Status, Sort Order, Meta Title, Meta Description, Image`

Aliases are accepted (`slug`, `title`, `parent slug`, `position`, `seo title`, `image url`, `thumbnail`, …).

| Endpoint | Notes |
|----------|-------|
| `GET /export?format=zip&q=&active=all&ids=` | ZIP: `categories.csv` + `images/<slug>.<ext>`; Image column holds the in-ZIP path. Covers past 200 MB fall back to their URL. |
| `GET /export?format=csv&…` | CSV only; Image column holds the public image URL. Header `X-Total-Rows`. |
| `GET /import-template` | Sample CSV. |
| `POST /import` | Multipart: `file` (+ `mode`, `dry_run`). |

**Import (`POST /api/dashboard/categories/import`)**

| Field | Value |
|-------|-------|
| `file` | `.csv` (≤ **2 MB**) or `.zip` (≤ **25 MB**, must contain `categories.csv` or a single `.csv`). Extension must match the content. ZIP64 / encrypted ZIPs rejected; each entry is inflated with a hard size cap. |
| `mode` | `upsert` (default) · `create` · `update` |
| `dry_run` | `true` (default) previews without saving; send `false` to apply |

Rows match on Handle (or a slug made from Name). Parent takes a handle — from the database or from an earlier/later row in the same file; loops and self-parents are rejected. Empty cells clear Description / Icon / Meta fields; empty Name, Status, Sort Order keep the current value. Handles still owned by a soft-deleted category are rejected.

**Image column:**

- path inside the ZIP (`images/kitchen.webp`) → read from the archive;
- URL on this API's own `/uploads/` (what a CSV export writes) → copied from disk;
- any other host → **not downloaded** (warning; no server-side fetch of user URLs);
- empty → current cover unchanged; a file identical to the current cover is skipped.

Every image is sniffed by magic bytes (JPEG, PNG, WebP, GIF), must be **≤ 1 MB**, is **always resized on the server** (same pipeline as `POST /:id/image`) and re-checked after resize. Images are validated in the dry run; on apply, category rows are written in one transaction, then covers are stored (an image failure becomes a row warning, the row itself is kept).

```json
{
  "message": "Imported: 3 created, 0 updated, 1 image",
  "dry_run": false,
  "mode": "upsert",
  "source": "zip",
  "images_in_zip": 1,
  "columns": ["Handle", "Name", "Parent", "Image"],
  "ignored_columns": [],
  "summary": { "total": 6, "create": 3, "update": 0, "skip": 0, "error": 3, "images": 1 },
  "rows": [
    { "row": 2, "handle": "home-living", "title": "Home & Living", "action": "create", "image": true, "errors": [], "warnings": [] }
  ]
}
```

### Category object

```ts
type Category = {
  id: string;
  parent_id: string | null;
  image_id: string | null;
  icon: string | null;          // Lucide name from icon catalog
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  image: PublicMedia | null;    // cover photo
  parent: { id: string; name: string; slug: string } | null;
  products_count: number;
  children_count: number;
};
```

**UI tip:** Prefer SVG `icon` for lists; use `image.path` when a cover photo exists.

---

## Dashboard products — `/api/dashboard/products`

Auth: STAFF. Vendors are scoped to their own shop and **cannot** open or edit Niyenin platform products (`vendor_id` null) or another store’s products — those return **403** `{ message: "This product is not in your store" }`. Elevated may pass `vendor_id` when creating, or omit / send `null` / `""` for the **Niyenin platform** catalog (no partner store).

### List / detail

| Method | Path | Notes |
|--------|------|--------|
| GET | `/` | `q?`, `vendor_id?`, `category_id?`, `status?`, `page`, `limit` → `{ products, pagination, permissions }` (see [bulk tools](#bulk-tools--export-import-bulk-edit-bulk-delete)) |
| GET | `/slug-preview?name=` | `{ slug }` |
| GET | `/shipping-defaults` | `{ shipping: { default_fee, free_threshold, vendor_override, can_edit } }` · `can_edit` = whether this user's `shipping_fee` will be saved |
| GET | `/:id` | Includes `gallery` |

### Create / update

`POST /` · `PATCH /:id`

```json
{
  "vendor_id": "1",
  "category_id": "2",
  "brand_id": "3",
  "name": "Wireless earbuds",
  "slug": "wireless-earbuds",
  "short_description": "Noise-cancelling buds",
  "description": "<p>Rich HTML from TipTap (sanitized)</p>",
  "type": "simple",
  "status": "draft",
  "price": 49.99,
  "stock_qty": 100,
  "sku": "EAR-001",
  "options": [{ "name": "Color", "values": ["Black", "White"] }],
  "variants": [
    {
      "title": "Black",
      "price": 49.99,
      "stock_qty": 50,
      "option_values": { "Color": "Black" }
    }
  ]
}
```

| Field | Notes |
|-------|--------|
| `vendor_id` | Shop id · elevated only · omit / `null` / `""` = Niyenin platform catalog · vendors always use their own shop (field ignored) |
| `type` | `simple` \| `variable` |
| `status` | `draft` \| `active` \| `archived` \| `out_of_stock` |
| `description` | Safe HTML subset (no script/PHP) · ≤20_000 |
| `short_description` | ≤500 plain text |
| `name_bn` | Optional Bangla name · ≤255 · safe text · `""`/`null` clears. The slug is shared by both languages |
| `short_description_bn` | Optional Bangla short description · ≤500 plain text · `""`/`null` clears |
| `description_bn` | Optional Bangla description · same safe HTML subset as `description` · ≤20_000 · `""`/`null` clears |
| `options` / `variants` | Required for meaningful variable products |
| `shipping_fee` | Optional · number 0–1,000,000 or `null` (use site default) · `0` = free · ignored for vendors when `shipping_vendor_override` is off |

### Images

| Method | Path | Multipart | Notes |
|--------|------|-----------|--------|
| POST | `/:id/thumbnail` | **`image`** | Primary thumbnail · max 5 MB · always resized |
| POST | `/:id/images` | **`images`** | Gallery · up to 12 files · max 5 MB each · always resized |
| POST | `/:id/images/:mediaId/primary` | — | Set primary from gallery |
| DELETE | `/:id/images/:mediaId` | — | Remove gallery image |

If no thumbnail exists, first gallery upload becomes primary.

### Delete

`DELETE /:id` — soft-delete product + variants.

### Bulk tools — export, import, bulk edit, bulk delete

Code: `routes/dashboardProductsBulk.ts`, `services/productImport.ts`, `lib/productCsv.ts`, `validators/productBulk.ts`.
`GET /` also returns `permissions` for the caller so the UI can hide what the role can't do:

| Role | `export` | `import` | `bulk_edit` | `bulk_edit_pricing` | `bulk_delete` | `all_stores` |
|------|----------|----------|-------------|---------------------|---------------|--------------|
| super_admin, admin | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| moderator | ✓ | — | ✓ (status, category, brand, featured) | — | — | ✓ |
| vendor | ✓ (own store) | ✓ (own store) | ✓ (own store) | ✓ | — | — |

Denied calls return **403** `{ message, code: "INSUFFICIENT_ROLE" }`.

| Method | Path | Body / query | Response |
|--------|------|--------------|----------|
| GET | `/export` | `q?`, `status?`, `category_id?`, `vendor_id?`, `ids?` (comma-separated, ≤500) | CSV download (`products-YYYY-MM-DD.csv`, UTF-8 BOM, ≤5,000 rows, header `X-Total-Rows`) |
| GET | `/import-template` | — | CSV with the column headers and one sample row |
| POST | `/import` | Multipart: **`file`** (.csv, ≤2 MB, ≤1,000 rows), `mode` = `upsert` (default) \| `create` \| `update`, `dry_run` = `true` (default) \| `false` | `{ message, dry_run, mode, columns, ignored_columns, summary { total, create, update, skip, error }, rows[] { row, handle, title, action, errors[], warnings[], product_id? } }` |
| POST | `/bulk` | `{ ids: string[] (1–500), changes }` | `{ message, updated, skipped[] { id, name, reason } }` |
| POST | `/bulk-delete` | `{ ids: string[] (1–500) }` · super_admin / admin | `{ message, deleted, skipped }` — soft-deletes products + variants (same as `DELETE /:id`) |

**CSV columns** (one row per product, Shopify-style): `Handle`, `Title`, `Status`, `Type`, `SKU`, `Barcode`, `Price`,
`Compare At Price`, `Cost Price`, `Stock`, `Category`, `Brand`, `Store`, `Short Description`, `Description (HTML)`,
`Shipping Fee`, `Featured`, `Meta Title`, `Meta Description`, `Image URL` (export only). Shopify / WooCommerce headers
such as `Name`, `Body (HTML)`, `Vendor`, `Variant Price`, `Variant Inventory Qty`, `Regular price` are accepted as aliases.

Import rules:

- Rows match existing products by `Handle` (slug). No handle → new product with a slug generated from `Title`.
- New products need `Title`, `Price`, `Category` and (staff only) `Store`; they are always `simple` and default to `draft`.
  Vendors' rows always go to their own store; the `Store` column is ignored for them.
- `Category`, `Brand`, `Store` accept a slug or name (active rows only). Unknown values are row errors.
- On update, an empty cell for an optional field clears it; empty `Title` / `Price` / `Category` / `Status` leave the value
  unchanged. Leave a column out to keep it as is.
- Variable products: only non-variant fields are updated (price, stock, SKU are skipped with a warning); `Type` can't change.
- Repeated handles (Shopify variant / image rows) are skipped. Images are never downloaded.
- Every text cell passes `withSafeInput`; `Description (HTML)` goes through the product HTML sanitizer. The file must be
  UTF-8 text — binary, HTML and PHP payloads are rejected (`code: "INVALID_CSV"`). `dry_run=true` writes nothing.
- Rows with errors are skipped on apply; the rest are written.

**`changes` for `/bulk`** (at least one key; omitted = unchanged):

```json
{
  "status": "active",
  "category_id": "4",
  "brand_id": null,
  "is_featured": true,
  "price": { "mode": "increase_percent", "value": 10 },
  "compare_at_price": null,
  "stock": { "mode": "set", "value": 25 },
  "shipping_fee": 0
}
```

`price.mode`: `set` \| `increase_percent` \| `decrease_percent` (≤100) \| `increase_amount` \| `decrease_amount`.
`stock.mode`: `set` \| `increase` \| `decrease`. Results are clamped at 0. Price, stock and compare-at changes apply to simple
products only (variable products are listed in `skipped`). `brand_id: null` removes the brand. Moderators may only send
`status`, `category_id`, `brand_id`, `is_featured`. Vendors' `shipping_fee` is ignored when vendor overrides are off.

### Product object (detail)

Includes: `id`, `vendor_id`, `category_id`, `brand_id`, `thumbnail_id`, `name`, `slug`, `description`, `short_description`, `name_bn`, `short_description_bn`, `description_bn`, `type`, `price`, `stock_qty`, `status`, `thumbnail`, `gallery`, `category`, `vendor`, `brand`, `options`, `variants`, …

---

## Multipart cheat sheet

| Endpoint | Field name | Max |
|----------|------------|-----|
| `POST /api/auth/me/avatar` | `avatar` | 5 MB |
| `POST /api/dashboard/auth/me/avatar` | `avatar` | 5 MB |
| `POST /api/dashboard/categories/:id/image` | `image` | **1 MB** |
| `POST /api/dashboard/brands/:id/image` | `image` | **1 MB** |
| `POST /api/dashboard/site-settings/og-image` | `image` | **1 MB** · resized |
| `POST /api/dashboard/site-settings/favicon` | `image` | **1 MB** · resized |
| `POST /api/dashboard/site-settings/login-logo` | `image` | **1 MB** · resized |
| `POST /api/dashboard/site-settings/login-image` | `image` | **1 MB** · resized |
| `POST /api/dashboard/products/:id/thumbnail` | `image` | **5 MB** · resized |
| `POST /api/dashboard/products/:id/images` | `images` | **5 MB** × 12 · resized |
| `POST /api/dashboard/shops/:id/logo` | `logo` | **5 MB** · resized |
| `POST /api/dashboard/shops/:idOrSlug/og-image` | `image` | **1 MB** · always resized on the server (1200×630) |
| `POST /api/dashboard/brands/:id/banner` | `banner` | **5 MB** · always resized on the server (1920×640) |
| `POST /api/dashboard/brands/:id/og-image` | `image` | **1 MB** · always resized on the server (1200×630) |
| `POST /api/dashboard/seo/og-image` | `image` | **1 MB** · always resized on the server (1200×630) |
| `POST /api/products/:idOrSlug/reviews` | `images` | **2 MB** × 4 · always resized on the server |
| `POST /api/dashboard/products/import` | `file` | **2 MB** · `.csv` only, UTF-8 text, ≤1,000 rows (not an image — no resize) |
| `POST /api/dashboard/categories/import` | `file` | `.csv` **2 MB** or `.zip` **25 MB** · ≤1,000 rows · bundled images ≤ **1 MB** each, always resized on the server |

Allowed MIME (all image uploads): `image/jpeg`, `image/png`, `image/webp`, `image/gif`.  
Do **not** upload SVG.

### Image dimensions (dashboard uploads)

Every dashboard image upload must match its preset's **shape** (aspect ratio within **3%**) and be **at least** the preset size. Larger images are accepted and shrunk on the server. EXIF rotation is applied before checking. The check runs in `checkImageDimensions()` (`src/lib/imageOptimize.ts`) before resizing; the dashboard runs the same rule before uploading.

| Preset | Minimum size | Shape | Used by |
|--------|--------------|-------|---------|
| `product` | 1200 × 1200 | 1:1 | product thumbnail / images |
| `category` | 400 × 400 | 1:1 | category cover |
| `brand` | 600 × 300 | 2:1 | brand logo |
| `shopLogo` | 512 × 512 | 1:1 | store logo |
| `shopBanner` / `brandBanner` | 1920 × 640 | 3:1 | store / brand banner |
| `ogImage` | 1200 × 630 | 1.9:1 | share images (SEO, store, brand) |
| `loginLogo` | 480 × 120 | 4:1 | dashboard login logo |
| `loginPanel` | 960 × 1200 | 4:5 | storefront login / register side image |
| `favicon` | 512 × 512 | 1:1 | favicon |
| `heroMainBg` · `heroMainProduct` · `heroSideBg` · `heroSideProduct` | 1600 × 700 · 880 × 700 · 800 × 700 · 440 × 480 | 16:7 · 5:4 · 8:7 · 11:12 | home hero slots |
| home blocks | see `HOME_BLOCK_PRESETS` | — | `/api/dashboard/home-blocks/:key/images` |

No dimension rule: customer and staff avatars (`/auth/me/avatar`, shared with storefront customers), review photos, and free-form home images (`homeGeneric`).

Errors (`400`):

```json
{ "message": "Image is 800 × 800 px — too small. It must be at least 1200 × 1200 px (1:1) so it stays sharp.", "code": "IMAGE_TOO_SMALL" }
{ "message": "Image is 1920 × 1080 px (16:9) but this spot needs a 1:1 shape — e.g. 1200 × 1200 px (1:1). Crop it to 1:1 and upload again.", "code": "IMAGE_WRONG_RATIO" }
```

Some routes prefix the code (e.g. `BANNER_TOO_SMALL`, `OG_IMAGE_WRONG_RATIO`) and swap the leading word ("Banner is …"). Category ZIP import keeps the row and reports the image as a warning.

---

## Public media object

```ts
type PublicMedia = {
  id: string;
  disk: string;
  file_name: string;
  original_name: string | null;
  file_path: string;   // e.g. "products"
  path: string;        // absolute URL for <img src>
  file_size: string | null;
  mime_type: string | null;
  alt_text: string | null;
  collection_name: string;
  is_public: boolean;
  sort_order: number;
};
```

---

## Agent / AI implementation notes

1. **Always** send `Authorization: Bearer` on dashboard and customer protected routes.
2. **Create category first as JSON**, then optionally `POST .../image` with field `image`.
3. **Category `icon`** must match `GET .../categories/icons` → `icons[].name` (not a free-form string).
4. **Product create** needs existing `category_id` and usually `brand_id`; elevated roles need `vendor_id` (shop).
5. **Variable products:** send `type: "variable"` plus `options` and `variants`.
6. **Rich product description** is HTML; server sanitizes to a safe tag subset.
7. Prefer exact error `message` / `code` for UI toasts; use `errors` for field highlighting when present.
8. IDs are **stringified bigints** in JSON (`"12"`), not numbers.
9. Soft-deletes return success with `message`; lists exclude soft-deleted rows.
10. Dashboard app (Vite) typically proxies or calls `http://localhost:8001`; storefront (Next) uses the same API host.

---

## Example flows

### Super admin: create category with icon + cover

```http
POST /api/dashboard/auth/login
{ "identifier": "super@niyenin.com", "password": "..." }

POST /api/dashboard/categories
Authorization: Bearer <accessToken>
{ "name": "Fashion", "icon": "Shirt", "is_active": true }

POST /api/dashboard/categories/42/image
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
image=<file ≤1MB>
```

### Vendor: list categories then create product

```http
GET /api/dashboard/categories?active=true&limit=100
POST /api/dashboard/products
{
  "category_id": "42",
  "brand_id": "7",
  "name": "Cotton tee",
  "type": "simple",
  "status": "draft",
  "price": 19.99,
  "stock_qty": 50
}
POST /api/dashboard/products/99/images
images=<file1>&images=<file2>
```

---

## Related source files

| Concern | Path |
|---------|------|
| Mounts | `backend-api/src/server.ts` |
| Category routes | `backend-api/src/routes/dashboardCategories.ts` |
| Category Zod | `backend-api/src/validators/category.ts` |
| Category image 1MB | `backend-api/src/lib/categoryImage.ts` |
| Icon names | `backend-api/src/data/category-icons.json` |
| Product routes | `backend-api/src/routes/dashboardProducts.ts` |
| Upload middleware | `backend-api/src/middleware/upload.ts` |
| Store chat REST | `backend-api/src/routes/storeChat.ts`, `src/lib/storeChat.ts`, `src/validators/storeChat.ts` |
| Store chat WebSocket + presence | `backend-api/src/lib/chatSocket.ts` (attached in `src/server.ts`) |
| Unsafe input guards | `backend-api/src/validators/customerAuth.ts` (`findUnsafeInputReason`) |

When routes change, update this file in the same PR.

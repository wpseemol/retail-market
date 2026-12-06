<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# frontend — agent guide

Next.js 16 (App Router) storefront for the Niyenin retail market. Local `pnpm dev` uses Webpack (`next dev --webpack`) because some Windows Application Control policies block the Turbopack/native SWC binary.
Data comes from `backend-api` (port 8001).

- **Port:** 3000 (`next dev --port 3000`)
- **API reference:** [`../backend-api/API.md`](../backend-api/API.md)
- **Change log:** [`CHANGELOG.md`](./CHANGELOG.md) — append every change you make here.
- **Security audit:** [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md) — mark items `Fixed YYYY-MM-DD` when resolved and update the root [`../SECURITY_AUDIT.md`](../SECURITY_AUDIT.md) counts.

## Stack

Next 16.4.6, React, next-auth 5 (beta), Redux Toolkit, framer-motion, Tailwind.

## Scripts

`dev`, `build`, `start`, `lint` (run from `frontend/` or `pnpm --filter frontend <script>`).

## Folder structure

```
frontend/src/
├── app/            # (auth), about, account, actions, api (incl. api/revalidate), auth, brands,
│                   # cart, checkout, contact, faq, shop, stores, terms, wishlist, sitemap.ts, robots.ts, manifest.ts
├── components/     # auth/, cart/, content/ (FAQ / Terms hero, FaqExplorer, HelpCta, PlainRichText),
│                   # home/ (Header, MobileAppTabBar, Footer, hero slider + side card, home sections),
│                   # product UI, reviews/ (PDP reviews + write dialog),
│                   # seo/ (JsonLd), showcase/ (store + brand page sections, theme, hero, directory),
│                   # ui/ (shadcn form, label, dialog, sheet, drawer/vaul, tooltip)
├── config/
├── hooks/          # useScrollChrome (hide header + mobile tabs on scroll down), wishlist, social login, …
├── i18n/           # config.ts (en | bn, cookie), dictionaries/{en,bn}.ts, server.ts (getLocale)
├── lib/            # api.ts, cart.ts, guestCartCookie.ts, cartTypes.ts, reviews.ts, utils.ts (cn), validators/,
│                   # seo.ts (buildMetadata, JSON-LD), showcase.ts, stores.ts, brands.ts, contentPages.ts
├── store/          # Redux slices: cart, wishlist, auth, siteChrome, connection
├── types/
├── auth.ts         # next-auth config
└── proxy.ts        # auth redirects / protected routes (Next.js 16; was middleware.ts)
```

## Conventions

- Server calls go through `src/lib/api.ts`; inside Docker the server side uses `INTERNAL_API_URL`. Current production is Vercel (see [`../DEPLOY.md`](../DEPLOY.md)). Set `PROXY_IP_SECRET` to the same value as the API so login limits see each shopper. `API_PUBLIC_KEY` and `API_SECRET_KEY` are server-only (same values as the API). Browser calls use `/api/backend`, which adds those headers. `next dev` reads `.env.dev`; `next build` and `next start` read `.env.prod`. A value already set on Vercel wins. `docker-compose.prod.yml` stays for a later VPS.
- The `/api/backend` route is a proxy to `backend-api` — the name is intentional, don't rename it.
- Guest cart lives in an encrypted cookie; logged-in cart lives in the DB and merges on login. The Redux cart also keeps a local copy and replays edits made while the browser is offline. A service worker (`public/sw.js`) keeps pages, scripts, and read requests you already loaded, and `/offline` is the fallback for an address that was never opened. It never stores `/api`, account, checkout, cart, wishlist or auth pages (personal data) — add new private routes to `PRIVATE_PREFIXES` and bump `CACHE` when that list changes.
- **Local-first catalog (RxDB):** browser IndexedDB via `src/lib/rxdb/` (`withCatalogCache` / `readThrough`, Dexie storage). Prefer `@/lib/rxdb` or `@/lib/rxdb/withCache` — do not import `./database` / `./sync` from server modules. Public catalog helpers (products, categories, brands, shops, home, pages, search) use stale-while-revalidate (~90 s catalog, ~20 s search). Never persist `null` / error envelopes / oversized payloads. Soft-empty on network failure is SSR-only; browser fetchers throw so IndexedDB stays clean. SSR always hits the API (no IndexedDB). Shop catalog + price range subscribe for background SWR updates (`useRxCatalog` / `subscribeCatalogCache`). Cart/wishlist stay Redux + sealed storage — not RxDB. Writes (checkout, auth, KYC) stay server-authoritative.
- **Prices:** show product prices with `ProductPrice` (or `useFormatPrice("card" | "page")`), never `formatPrice` directly on a product card or the product page — the super admin picks the look in Settings → Shop (`PriceFormatProvider`). Cart, checkout and orders use plain `formatPrice`.
- **Auth:** JWTs live only in the Auth.js httpOnly cookie (`authjs.session-token`) — never localStorage, and never on the client-visible session (`session.accessToken` was removed). Server code reads tokens with `readSessionToken(request)` (route handlers) or `readServerSessionToken()` (actions / RSC). Logout goes through `logoutSession()` → `logoutAction()`, which revokes the API session. Post-login redirects must use `safeNextPath`. Root layout calls `auth()` and passes the session into `SessionProvider` + Redux so the account menu does not flash on reload. Login/register use shadcn Form + Zod, fetch CSRF (`/api/backend/csrf`) and optional Google reCAPTCHA (`/api/backend/auth/captcha-config`), and pass `csrfToken` / `captchaToken` through Auth.js to the API.
- **Sealed localStorage:** cart, wishlist, site-chrome, contact details, and recent search use `lib/secureLocalStorage.ts` (`niy1.` seal) so DevTools does not show plain JSON. Theme may stay plain (`niyenin-theme` + cookie).
- **Cart header cookie:** `niyenin-cart-ui` stores count|subtotal (readable) so SSR can paint the badge/total; real lines stay in encrypted `nyn_cart` (guest) or the DB (user).
- **Footer / top-bar social icons:** list + default order in `lib/socialLinks.ts`; the super admin sets the order (Dashboard → Settings → Footer) and it arrives as `chrome.social_order` → `siteChrome.socialOrder`. Payment logos are one image, `public/images/payment-methods.png`.
- **Site chrome:** layout passes nav / topbar / footer into `StoreProvider` as Redux preloaded state (no empty-nav flash). `SiteChromeHydrator` also writes sealed `localStorage` (`niyenin.site-chrome.v1`) for the next reload. Header may briefly pulse theme/nav until ready; auth + cart use cookie/session seeds.
- **Product copy:** `short_description` is plain text (cards / PDP blurb). `description` is TipTap HTML — render only through `SafeHtml` / `sanitizeProductHtml` (`src/lib/safeHtml.ts`), never as raw children of a `<p>`.
- Forms use shadcn `Form` + react-hook-form + `zodResolver`, with safe-input checks on strings. Primitives live in `src/components/ui/` (`form`, `label`, `dialog` — built on the `radix-ui` package). For translated validation messages, build the Zod schema from the dictionary (see `src/lib/validators/review.ts`).
- Modals that sit above the sticky header use `z-[90]`+; `QuickView` uses `z-[100]`. The page-change bar (`NavigationProgress`, z-index 100000) sits above both.
- A green top bar shows on a full reload (SSR `#rm-boot-bar` + `BootProgress`) and on client page changes (`nextjs-toploader` in `NavigationProgress`).
- **Language (English / Bangla):** no hard-coded UI copy in components. Add the key to `src/i18n/dictionaries/en.ts` and `bn.ts`, then use `const { t } = useI18n()` (client) or `await getDictionary()` from `@/i18n/server` (server). Use `format(t.x.y, { count })` for placeholders. The locale lives in the `NEXT_LOCALE` cookie; URLs are not prefixed. Bangladesh only — no currency or country selectors (prices are BDT). Admin content with optional `*_bn` fields (categories, brands, stores, products) is picked per locale with `categoryName`, `brandText`, `storeText` and `localizeProduct`; SEO metadata and JSON-LD stay English.
- **SEO:** every page builds metadata with `buildMetadata()` from `src/lib/seo.ts` (canonical, OG, robots) and adds JSON-LD through `components/seo/JsonLd`. `generateMetadata` and the page must request the exact same API URL (share a `pageQuery()` helper) so Next dedupes the fetch. Filtered / sorted / search variants are `noindex`. Next 16 streams metadata to normal browsers — check `<head>` with a `Googlebot` user agent.
- **Cache tags:** API fetches use tags like `products`, `product:<slug>`, `stores`, `store:<slug>`, `brands`, `brand:<slug>`, `categories`, `pages`, `page:<key>`, `home` / `home-blocks` / `home-hero`, `site-settings`, `reviews`. `POST /api/revalidate` (header `x-revalidate-secret` = `REVALIDATE_SECRET`) accepts that allowlist after dashboard edits.
- **Showcase pages:** store and brand pages share `components/showcase/`. Wrap them in `ShowcaseTheme` and use the `sc-accent*` tokens for vendor colours, never raw hex.
- **Content pages:** `/faq` and `/terms` are edited in the dashboard and fetched with `fetchContentPage(key)` (tags `pages`, `page:<key>`). Render admin text with `PlainRichText` (blank line = paragraph, `- ` = bullet), never as HTML. Return `notFound()` when the page is unpublished.
- **Store chat:** store page `StoreChatButton` (presence badge + start chat; login required), product page `ProductChatButton` (chat with the store that sells it), Account → Messages "New chat" (`StartChatDialog`: optional product picker — no product means the support moderators answer; chats carry `kind` + `product`), Account → Messages (`/account/messages`, `components/chat/`). Real time uses `hooks/useChatSocket.ts`: ticket from `/api/backend/chat/ws-ticket`, then a direct WebSocket to `NEXT_PUBLIC_API_URL` (the `/api/backend` proxy cannot upgrade sockets); screens poll when it reports `polling`. The header owns the single shopper chat socket (`useChatUnreadSync`); the avatar badge, account-menu note, hamburger / tab-bar badges and sidebar read `useChatUnread` — call `refreshChatUnread()` after anything that reads or deletes a chat. Products appear in chats as cards (`ChatProductCard`; the thread's "Attach a product" sends `product_id`). Shoppers delete a conversation through `DeleteChatDialog` (confirm popup → `DELETE /api/chat/conversations/:id`; hides it for them only). Copy in the `storeChat` dictionary section (en + bn). Footer Customer Care always has a "Support chat" link to `/account/support`.
- **Website support badge:** `ChatMessage.staff` replies in `StoreChatThread` show a "Niyenin support" badge (`storeChat.supportBadge`) instead of the store name; support can also write first, which lands in the shopper's support chat under Messages.
- **Support:** Account → Help & support (`/account/support`, `/account/support/[id]`) lives in `components/support/`. Channels come from public `GET /api/support/channels` (live chat, ticket, email `mailto:`, phone / WhatsApp). Threads poll `GET /api/support/tickets/:id?after=<lastId>` (4 s chat, 20 s ticket; no websockets). Copy is in the `support` dictionary section (en + bn); topics mirror `SUPPORT_CATEGORIES_BY_ROLE.customer` in the API (`lib/support.ts`).
- **Page width:** every page body sits in `container mx-auto px-4 sm:px-6` (max 96 rem, same as header and footer). Never add `max-w-full` / `max-w-none` on the same element — it cancels the container width.
- **Prices & card themes:** render prices only through `components/shop/ProductPrice` (selling price large, original price small + struck through, only when there is an offer). `ShopProduct.priceMin` is the selling price, `comparePrice` the optional original. Product card looks live in `lib/productCardThemes.ts` (`PRODUCT_CARD_TOKENS`); the super admin's choice (`site-settings` → `shop.card_theme`) reaches cards through `ProductCardThemeProvider` in the root layout. A new theme needs its id in the API enum, the dashboard list/preview, and tokens here.
- Read `node_modules/next/dist/docs/` before using Next APIs (see block above).

## Workspace rules

See `../.cursor/rules/`: `form-upload-security.mdc`, `confirm-destructive-actions.mdc`, `changelog-tracking.mdc`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

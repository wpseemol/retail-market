# frontend — Changelog

Every change made to this app is recorded here, newest first.
Format: date heading, then one bullet per change with the files touched.

## 2026-12-06

### Delete chat: updated explanation

- `src/i18n/dictionaries/{en,bn}.ts`: the delete-conversation text now says the store can no longer see it and that Niyenin admins may keep a private copy for a limited time before it is removed automatically.

### Platform messages labelled with the brand name

- `src/i18n/dictionaries/{en,bn}.ts`: the "Website support" badge and the support chat header now read "Niyenin support" / "নিয়েনিন সাপোর্ট" (the hint text follows). Replaces the generic wording.

### Messages: "Website support" badge

- `src/components/chat/StoreChatThread.tsx`: replies written by website support (`message.staff`) get a highlighted bubble and a **Website support** badge instead of the store name, so shoppers can tell them apart from the store. Also applies to messages website support sends first. `src/lib/chat.ts`: `ChatMessage.staff`; `src/i18n/dictionaries/{en,bn}.ts`: `storeChat.supportBadge`, `supportBadgeHint`.

### Count badge: number centred in the circle

- `src/components/home/NavCountBadge.tsx`: the digits sat about 1px above the middle of the green circle (measured on a zoomed screenshot); the label is now wrapped in a span nudged down 1px. Applies to cart, wishlist, account and tab-bar badges.
- `src/app/globals.css`: `nav-badge-pop` now animates the `scale` property only. Tailwind v4 positions the badge with `translate`, so the old `transform: translate(50%, -50%)` keyframes offset it twice and made it jump while popping in.

### Header: new-message badge like the cart bag

- `src/hooks/useChatUnread.ts`: rewritten as one shared store. `useChatUnreadSync` (mounted once in `Header.tsx`) fetches the shopper's unread chats, listens on the chat WebSocket for store replies, polls every 60 s as a fallback and refreshes when the tab regains focus. `useChatUnread` just reads it and now returns `{ count, chats }` (count = total unread messages). `refreshChatUnread()` is called after the thread is read and after a delete so the badge drops at once.
- `src/components/home/AccountMenu.tsx`: green count badge (`NavCountBadge`) on the avatar. Opening the menu shows a highlighted note — "You have N new messages", who wrote, a preview, and a button that opens that chat (or the Messages list when there are several). New "Messages" menu item with a count. Same note in the mobile drawer.
- `src/components/home/Header.tsx`: badge on the mobile hamburger; `MobileAppTabBar.tsx`: badge on the Account tab; `AccountSidebar.tsx` uses the shared count.
- `StoreChatThread.tsx` / `StoreChatInbox.tsx`: refresh the badge. `src/i18n/dictionaries/{en,bn}.ts`: `account.myMessages` and `account.unread.*`.

### Messages: product cards and "Attach a product"

- `src/components/chat/ChatProductCard.tsx` (new): product details inside a conversation (photo, name, ৳ price, link to `/shop/<slug>`); `StoreChatThread.tsx` shows it above the message text.
- `StoreChatThread.tsx`: new **Attach a product** button under the composer (store chats only list that store's products): the picked product travels as `product_id`, shows as a card in the chat, and the header product updates. `StartChatDialog.tsx` exports `ProductPicker` (new `onlyShop`) and `ProductChip`.
- `src/lib/chat.ts`: `ChatMessageProduct`, `ChatMessage.product`. `src/i18n/dictionaries/{en,bn}.ts`: `thread.viewProduct`, `attach`, `attachHint`, `attachRemove`.

### Messages: shoppers can delete a conversation

- `src/components/chat/DeleteChatDialog.tsx` (new): confirm popup, then `DELETE /api/chat/conversations/:id`. Used by `StoreChatInbox.tsx` (trash button on every row) and `StoreChatThread.tsx` (Delete chat button, then back to Messages).
- `src/i18n/dictionaries/{en,bn}.ts`: `storeChat.remove` copy. The popup explains the chat disappears for the shopper, the store may keep a record, and the platform deletes old chats automatically.

### Hero slider: no slide transition, animation times, 4 SVG cursors with sizes

- `src/components/home/HeroMainSlider.tsx`: removed the slide-to-slide transition (and its leaving-layer logic, which was the source of the blinking). A change swaps the slide at once; the image and text then enter with their own animation and the dashboard times (`imageMs`, `textMs`), and the background fades/settles in. Entrance animations run in a layout effect so a new slide is never painted un-animated.
- `src/lib/homeHero.ts`: `heroCursorCss()` builds the CSS cursor from `cursor_style` / `cursor_size` (hotspot computed per style) or the uploaded icon; `resolveHeroSlides` now returns `imageMs`, `textMs`, `cursor`. Times are clamped to 300–2000.
- `public/cursors/{triangle,arrow,ring,diamond}-{small,medium,big}[-active].svg` (24 files): the built-in pointers; the `-active` solid version shows over buttons/links and while dragging. Replaces `hero-cursor*.svg`. `src/app/globals.css` fallback now uses `triangle-medium`.

### Hero slider: fix blinking on change, image/text animations and cursor from the dashboard

- **Blink fix (`HeroMainSlider.tsx`):** the old slide's animations were cancelled before React hid it, so for a frame the old slide re-appeared over the new one. They are now released in a layout effect in the same commit that hides it. The old slide's idle float also keeps running until it is hidden (it used to snap back 8 px).
- **Blink fix (images):** non-first slides were `loading="lazy"` while hidden, so their image only started loading when the slide appeared and popped in. `HeroBg` / `HeroProduct` take an `eager` prop (`HeroMedia.tsx`); every slide's images and the corner icon load up front.
- **Animations:** `imageAnimation` (`slide` | `zoom` | `rise` | `fade`) and `textAnimation` (`slide` | `rise` | `fade`) come from the `hero_slider` block; `lib/homeHero.ts` validates them, falls back to `slide`, and `HeroBanner.tsx` passes them through.
- **Cursor:** optional `cursor_image` from the dashboard (`safeCursorImage` allows only plain path/URL characters before it reaches CSS) with `cursor_hotspot`; set as `--hero-cursor` / `--hero-cursor-active` on the card. Without one, the built-in triangle is used (`globals.css`).

### Hero slider: layered motion, autoplay progress dots, triangle cursor

- `src/components/home/HeroMainSlider.tsx`: after the slide transition, each slide animates in layers like the promo slider: copy lines stagger in (`data-hero-part`), the product enters with a bigger parallax + scale (`data-hero-product`), the background settles with a slow zoom (`data-hero-bg`), and the visible product floats gently (`data-hero-float`). All Web Animations API, direction-aware, cancelled on the next change, with a timeout so copy is never left hidden in a throttled tab.
- Autoplay is now driven by the active dot's fill: the dot grows into a pill that fills green over the autoplay time, and `animationend` goes to the next slide. Hover / keyboard focus / hidden tab pause the fill and the timer together and resume exactly where they stopped. The old `setInterval` is gone. Reduced motion: no autoplay, dot shown full.
- `src/app/globals.css`: `hero-progress` keyframes + `[data-hero-progress]` (exempt from the site-wide `animation: none`); `.hero-cursor` custom cursor.
- `public/cursors/hero-cursor.svg`, `hero-cursor-active.svg` (new): the green triangle from the hero art as the mouse cursor over the slider; filled version over buttons/links and while dragging. Falls back to the default arrow / pointer.
- `src/components/home/PromoBannerSlider.tsx`: leaving hover now restarts the progress fill with the autoplay timer (they drifted before).

### Hero slider: remove empty strip at the bottom

- `src/components/home/HeroMainSlider.tsx`: the card is now a flex column and the slide grid is `flex-1`, so the slide layers (and their background) fill the full card height. Before, the card stretched to match the side promo but the slide stayed shorter, leaving a dark empty band under the content.

### Hero slider: real animations, pause on hover, drag
- `src/components/home/HeroMainSlider.tsx` rewritten. The old opacity crossfade overlapped the two slides' text (and showed two decorative triangles at once). Now each slide is a full layer (background + content) animated with the Web Animations API: `slide` (default, both slides move together), `slide_vertical`, `fade` and `zoom` (old slide fades out first, then the new one in, so nothing overlaps). Duration comes from the dashboard. Timer fallback so a throttled tab never leaves the old slide stuck.
- Autoplay stops while the mouse is over the card (or a control has keyboard focus) and starts again, with a full interval, when the pointer leaves. It also pauses in background tabs and during a touch.
- Mouse drag and touch swipe change slides (a drag does not trigger the link under the pointer). Cursors: `grab` / `grabbing` on the card, `pointer` on dots, arrows and the button. Respects `prefers-reduced-motion`.
- `src/lib/homeHero.ts`: `HeroSliderTransition`, validated `transition` / `transitionMs` in `resolveHeroSlides`. `HeroBanner.tsx` passes them through.

### Home hero main banner is now a slider
- `src/components/home/HeroMainSlider.tsx` (new, client): crossfade slider for the large left hero card. Dots, prev/next, autoplay that pauses on hover/focus, swipe on touch, `prefers-reduced-motion` respected, ARIA carousel roles, only the first slide's images are `priority`. One slide shows no controls.
- `src/components/home/HeroMedia.tsx` (new): shared `HeroBg` / `HeroProduct` (moved out of `HeroBanner.tsx`).
- `src/components/home/HeroBanner.tsx`: renders the slider plus the unchanged side card; takes the CMS `hero_slider` block.
- `src/lib/homeHero.ts`: `HeroSlide` types and `resolveHeroSlides` (falls back to the legacy single main banner if the block is missing or invalid).
- `src/app/page.tsx`: passes `home.blocks.hero_slider` to `HeroBanner`.
- `src/components/home/LatestProducts/BottomBanners.tsx`: the two "Starting 560.99" banners now read `৳5,999` (Taka).

### Home hero price shows Taka
- `src/lib/homeHero.ts`: fallback hero `price_label` changed from `$ 180.99` to `৳18,099` (Bangladesh store). The live value comes from the dashboard (Content → Home content → Hero banner).

### Remove "quality not configured" dev warnings on Deals images
- `next.config.ts`: added `images.qualities: [75, 90, 92]`. The Deals of the Day blocks (`DealsLeftPromo.tsx`, `DealsCenterProduct.tsx`, `DealsRightProduct.tsx`) pass `quality={90}` / `quality={92}`, and Next.js warned on every page load because those values were not in the allowed list. Image quality is unchanged.

### Price format chosen by the super admin (cards vs product page)
- `src/lib/money.ts`: `PriceFormat`, `formatPriceAs` (`BDT 82,990` · `Tk 10,800` · `24,999৳` · `৳24,999`), `normalizePriceFormat`.
- `src/components/providers/PriceFormatProvider.tsx` + `useFormatPrice("card" | "page")`, mounted in `src/app/layout.tsx` from `settings.shop.card_price_format` / `page_price_format` (`src/lib/siteSettings.ts`).
- `ProductPrice` takes `surface` (default `card`); the product page and quick view use `page`. Home product cards (`LatestProductsSection`, `LatestItemsSidebar`, `DealsCenterProduct`, `DealsRightProduct`) and `ShowcaseProductCard` follow the card format. Cart, checkout, orders, search suggestions and the price slider keep the standard look. Default stays `BDT 82,990`.

### Security audit: session, redirects, offline cache, proxy and sanitizer
- `src/lib/safeHtml.ts`: allowlist rebuild of rich HTML (stray `<` / `>` escaped, entity-hidden `javascript:` and `//host` links dropped); the unsafe-input fallback re-escapes text instead of decoding entities into markup.
- `src/auth.ts`, `src/types/next-auth.d.ts`: the backend access token is no longer on the client-visible session (`/api/auth/session`) (FE-05). `src/lib/sessionToken.ts` adds `readServerSessionToken()`; `src/app/actions/auth.ts` uses it.
- `src/app/actions/auth.ts` `logoutAction`: revokes the backend session (`POST /api/auth/logout`) before clearing the cookie. `src/lib/logoutSession.ts` also clears the offline cache.
- `public/sw.js`: never caches `/api`, `/account`, `/checkout`, `/wishlist`, `/cart`, `/login`, `/register`, `/orders` or `no-store` / `private` responses; cache renamed `niyenin-pages-v4` so old caches holding personal data are dropped; a `logout` message wipes it.
- `src/lib/authRedirect.ts`, `src/proxy.ts`: one `safeNextPath` rejects `\`, tabs/newlines and anything that resolves off-site (`/\t/evil.com`) (FE-04).
- `src/app/api/backend/[...path]/route.ts`: refuses `dashboard/*` paths and `.` / `..` / slash-bearing segments; segments are re-encoded (FE-12). With the API keeping customer refresh tokens stable, the ~1-hour forced logout is gone (FE-11).
- `src/lib/payment.ts` `isTrustedGatewayUrl` used by `CheckoutPageContent.tsx`, `CheckoutResultContent.tsx`, `BulkOrderPageContent.tsx`: only follow HTTPS `*.sslcommerz.com` payment links (FE-10).
- `next.config.ts`: `Content-Security-Policy: object-src 'none'; base-uri 'self'; frame-ancestors 'none'` (FE-06 still needs a script policy).
- `src/lib/validators/customerAuth.ts`: bounded safe-input regexes. `src/lib/reviews.ts`: eligibility no longer returns `orderId`.

### Shop price range slider: modern style

- `components/shop/ShopSidebar.tsx`: slimmer gradient track whose fill now lines up exactly with the thumbs, value bubbles above the thumbs on hover / drag, and the MIN / MAX field labels fixed (the `text-2.5` class did not exist, so they rendered oversized; now `text-[10px]`).
- `app/globals.css` (`.shop-range`): 22 px white thumbs with a brand ring, centre dot, soft shadow and hover halo; only the thumbs take pointer events so the two overlaid sliders never block each other.

### Chat: pick a product or talk to support

- `components/chat/StartChatDialog.tsx` (new): start-chat dialog with an optional product search (header-search endpoint). A selected product routes the chat to the store that sells it; none routes it to the support moderators (with an online badge). Explains who will answer.
- `components/chat/ProductChatButton.tsx` (new) on `components/shop/ProductPageContent.tsx`: “Chat about this product” (guests get a login link back to the product).
- `components/chat/StoreChatInbox.tsx`: “New chat” button, support rows (headset, “Support team”), product line per chat. `StoreChatThread.tsx`: support header without “Visit store”, product card linking to the product, support offline note.
- `lib/chat.ts` (`kind`, `product`), dictionaries en + bn (`storeChat.start`, `newChat`, `buttonProduct`, `supportName`, thread / inbox copy).

### Social icons hide when their link is removed

- No code change needed: `Footer.tsx` / `TopBar.tsx` already skip any network whose URL is empty, which is what the new dashboard "Remove" does.

### Footer: payment methods image + super-admin social icon order

- `components/home/Footer.tsx`: the five coloured text badges (Master / AMEX / VISA / Discover / PayPal) are replaced by the supplied `public/images/payment-methods.png` (alt text `footer.paymentMethods`, en + bn). Social icons now follow the order chosen in the dashboard and still hide networks without a URL.
- `lib/socialLinks.ts` (shared icon list + `orderSocialLinks`), `store/siteChromeSlice.ts` (`socialOrder`), `app/layout.tsx` + `lib/siteSettings.ts` (`chrome.social_order`), `components/home/TopBar.tsx` (same order in the top bar).
- Note: the supplied image is only 300×26 px, so it is shown at that size; a 2× / 3× export would look sharper on retina screens.

### Chat with a store (WebSocket, online status, login required) + footer support chat link

- `components/chat/StoreChatButton.tsx` + `StorePresenceBadge.tsx`: store page strip with an Online / Offline (last seen) badge and "Chat with store"; guests get "Log in to chat" → `/login?next=/stores/<slug>`. Logged-in shoppers start the chat from a shadcn Form dialog. `app/stores/[slug]/page.tsx` renders it under the hero.
- `app/account/messages` + `[id]`: `StoreChatInbox` (conversation list, unread, store online dots) and `StoreChatThread` (live messages, typing, presence; polls every 5 s if the socket is unavailable). Behind the existing `/account` login guard.
- `hooks/useChatSocket.ts` (ticket via `/api/backend/chat/ws-ticket`, direct `wss://` to `NEXT_PUBLIC_API_URL`, backoff, `polling` status), `hooks/useChatUnread.ts`, `lib/chat.ts`, `lib/validators/storeChat.ts` (Zod + safe-input).
- `AccountSidebar.tsx`: "Messages" link with unread badge. `Footer.tsx`: "Support chat" link (`/account/support`) always present in Customer Care. Dictionaries (en + bn): `storeChat` section and `footer.links.supportChat`.

### Select dropdown arrow fixed (live chat topic + two more)

- `components/ui/native-select.tsx` (new): `NativeSelect` hides the browser arrow (it hugged the right border) and draws a `ChevronDown` inset 14 px, with right padding so long labels never run under it.
- Used in `components/support/SupportRequestDialog.tsx` (live chat / ticket topic), `app/account/addresses/page.tsx` (address type) and `components/bulk/BulkOrderPageContent.tsx` (saved address) — the same flaw was in all three.

### Account pages: back inside the site container

- `app/account/layout.tsx`: removed `max-w-full` from the wrapper. It overrode the `container` max-width, so `/account`, `/account/orders`, `/account/addresses` and `/account/support/*` stretched edge to edge on wide screens instead of lining up with the header, footer and other pages (`container mx-auto px-4 sm:px-6`).

### Product card NEW badge: corner ribbon + hide on hover

- `components/shop/ShopProductCard.tsx`: new `corner` badge (diagonal ribbon across the top-left corner of the photo) is now the Classic theme badge. Every badge style (`corner`, `tag`, `pill`, `block`) slides up-left and fades out in 300 ms while the card is hovered or focused, so it no longer covers the photo; touch screens keep it visible and `prefers-reduced-motion` skips the movement.
- `lib/productCardThemes.ts`: badge style `ribbon` replaced by `corner`.

### Clear prices + selectable product card themes

- `components/shop/ProductPrice.tsx` (new): single price layout. Selling price keeps the bold green style; an offer shows the original price **smaller, struck through**, plus a `-x%` chip; no offer shows only the price. Used by `ShopProductCard` (grid + list), `ProductPageContent` (title price + related list), `QuickViewModal`, `WishlistPageContent`; `ShowcaseProductCard` and the home product lists got the same smaller struck price.
- `lib/products.ts`, `components/shop/types.ts`, `lib/money.ts`: `ShopProduct.comparePrice` (set only when above the price) and `discountPercent()`. `priceMax` is now just the price — the old “BDT 119,880 - BDT 131,880” looked like a range but was price vs original price. Quick view / related items no longer strike through the price when there is no offer.
- `lib/productCardThemes.ts`, `components/providers/ProductCardThemeProvider.tsx` (new), `app/layout.tsx`, `lib/siteSettings.ts`: 5 card themes (`classic` = today, `minimal`, `elevated`, `soft`, `bold`) chosen by the super admin (`shop.card_theme`). `ShopProductCard` reads the tokens: surface, radius, image well, text alignment, button shape and the NEW badge style (ribbon / tag / pill / block).
- `i18n/dictionaries/{en,bn}.ts`: `productPrice` (screen-reader labels “Price”, “Original price”, “{percent}% off”).

### Footer: Google Play + App Store badge SVGs

- `components/home/StoreBadges.tsx` (new): `GooglePlayBadgeIcon` and `AppStoreBadgeIcon` (supplied white-on-black SVG artwork incl. lettering; unique gradient / clip ids).
- `components/home/Footer.tsx`: replaced the hand-built icon + text buttons with the badges inside the same black buttons; `aria-label` still comes from `footer.getItOn` / `footer.downloadOn`.

### Customer support: Account → Help & support

- `app/account/support/page.tsx` + `[id]/page.tsx`, `components/support/`: channel picker (live chat, ticket, email, phone / WhatsApp from `GET /api/support/channels`), conversation list with status tabs + unread dot, new request dialog (shadcn Form + Zod, topic / subject / optional own order / message), thread with 4 s (chat) / 20 s (ticket) polling, composer, close with a confirm dialog.
- `lib/support.ts`, `lib/validators/support.ts`: types, shared limits, dictionary-based Zod messages with safe-input checks.
- `i18n/dictionaries/{en,bn}.ts`: new `support` section (English + Bangla).
- `AccountSidebar.tsx`: "Help & Support" link.
- `AGENTS.md`: support convention.

## 2026-12-03

### Header cart / wishlist badge alignment

- `NavCountBadge.tsx`: badge sits on the icon corner (`translate-x/y 1/2`).
- `Header.tsx` + `MobileAppTabBar.tsx`: wrap cart/wishlist icons in a fixed `size-7` / `size-5` box so the badge centers on the icon, not the padded link.

### Header cart count badge polish

- `components/home/NavCountBadge.tsx`: shared count pip (brand primary, ring, tabular nums, 99+, soft pop animation).
- `Header.tsx` cart + wishlist and `MobileAppTabBar.tsx` cart use it; `globals.css` adds `nav-badge-pop` (respects reduced motion).

### Fix RxDB DB9 on storefront catalog cache

- `lib/rxdb/database.ts`: drop `ignoreDuplicate: true` (throws DB9 without RxDB dev-mode). Use `closeDuplicates` in development for Next.js HMR; reset `dbPromise` if create fails.

### Account gender select chevron

- `components/account/AccountProfile.tsx`: native gender `<select>` uses `appearance-none` plus a Lucide `ChevronDown` so the arrow matches AuthInput fields.

### Account profile drop duplicate top header

- `components/account/AccountProfile.tsx` + `app/account/page.tsx`: removed the top name/avatar/email/logout strip (sidebar already shows that); “Change photo” stays on the Personal details card and opens the avatar dialog.

### Account page compact layout + avatar popup

- `components/account/AccountProfile.tsx`: slim header; avatar change opens a dialog; personal details use shadcn Form + Zod (`onBlur` / revalidate `onChange`); two-column layout (details | verification + password) with `min-w-0` / `overflow-x-hidden` so the page does not scroll sideways.
- `components/account/AccountAvatarDialog.tsx`: upload + built-in presets in a popup (size/MIME/magic-byte checks; resize note in copy).
- `components/account/AccountPassword.tsx` + `AccountVerification.tsx`: denser cards; password form uses shadcn Form + `createSetPasswordSchema`; verification adds safe-input checks on phone/code.
- `lib/validators/customerAuth.ts`: `createSetPasswordSchema` for zodResolver.
- `app/account/layout.tsx` + `page.tsx`: tighter padding and matching loading skeleton.
- `components/account/AccountSidebar.tsx`: narrower sticky rail and smaller promo card so the profile pane fits better in one viewport.

## 2026-11-18

### Deploy docs (API cPanel env)

- Root `DEPLOY.md`: Spaceship API env table clarifies empty `REDIS_URL`, no storefront-only keys on the API, and matching `PROXY_IP_SECRET` / `REVALIDATE_SECRET` with Vercel.

### Next revalidate tag allowlist

- `app/api/revalidate/route.ts` `TAG_RE` now accepts `products` / `product:*`, `pages` / `page:*`, `categories` / `category:*`, `home` / `home-blocks` / `home-hero` (backend was sending these; Next previously dropped them).

### RxDB / cache hygiene follow-up

- `lib/rxdb/sync.ts`: skip `null` / error envelopes / payloads over 1.5 MB; ignore poisoned local docs; `seedCatalogCache` + `subscribeCatalogCache` via `withCache`.
- Barrel (`lib/rxdb/index.ts`) only exports safe helpers (no Dexie on SSR import path).
- Soft-empty on network failure is SSR-only for products/brands/shops/categories/pages/home; browser throws so IndexedDB stays clean.
- Shop catalog subscribes to page-1 cache for background SWR; `usePriceRange` uses `useRxCatalog`; bulk-order catalog uses `withCatalogCache`.

### RxDB coverage audit

- Wired `withCatalogCache` for site settings, home hero, content pages, search suggest + browse shelf/covers/suggested products (reuse product list cache).

### Storefront RxDB local-first catalog cache

- `lib/rxdb/`: Dexie IndexedDB DB + `readThrough` / `withCatalogCache` (stale-while-revalidate); SSR skips RxDB.
- Wired into products, categories, brands, shops, home blocks; shop catalog infinite scroll uses the same cache.
- `hooks/useRxCatalog.ts` for live cache subscriptions; cart/wishlist unchanged (Redux).

### Become a seller page + CSRF

- `/become-seller`: ContentHero + step rail; tighter shadcn Form + Zod (phone / safe-input / fee-terms checkbox).
- Draft, document upload, and submit send `X-CSRF-Token` via `fetchCsrfToken` (`apiFetch` / `apiUpload`).
- i18n (en/bn) copy updated; no staff-role wording for applicants.

### Search result thumbnails blank

- `HeaderSearch` `Thumb`: use `loading="eager"` (lazy + overflow portal left product images blank) and fall back to a letter on `onError`.

### Footer FAQ + Become a seller links

- `Footer.tsx`: Customer Care always keeps **FAQ → `/faq`** and **Become a seller → `/become-seller`** (repairs drifted CMS hrefs); fallback order matches the design column.

### Deals of the Day slides + motion

- `DealsOfTheDaySection` / left / center / right consume CMS `deals_of_day` (center + right slide arrays).
- Center/right thumb carousels use WAAPI product change animation + autoplay loop (pause on hover); dropped framer-motion.
- HQ transparent `public/images/deals/*-v2.webp` cutouts (white BG removed) at preset sizes; Next Image `quality={90–92}`.

### Deals product art quality + transparency

- Regenerated left/center/right deal product WebPs with flood-fill background removal; thumbs derived from mains.

### Latest products tab + sidebar motion

- `LatestProductsSection`: WAAPI staggered product enter on tab change; tabs auto-advance every 4.5s (pause on hover/focus); dropped framer-motion.
- `LatestItemsSidebar`: page change animates list rows via WAAPI; pages auto-loop every 5s with animated arrows.

### Best seller tab + arrow motion

- `BestSellerSection`: tab switches animate via Web Animations API (staggered cards); carousel uses CSS `translate3d` transitions (framer-motion is skipped site-wide); arrow buttons stay visible with hover/press scale and disable at ends.

### Promo slider product art + ratio presets

- Added `PromoBannerSlider_Product_2.png` (UltraWide) and `Product_3.png` (Yoga); refreshed `PromoBannerSlider_bg.png` (1920×870).
- Defaults point slides 2–3 at the new art; Tailwind dark bg filter uses canonical `dark:filter-[…]`.
- Slide dots: `role="tab"` + `aria-selected` (fixes button/`aria-selected` warning); UltraWide product art replaced with a higher-quality 1000×750 PNG.
- Banner stays charcoal in light + dark (removed invert-to-white); Product 2/3 white studio backdrops punched to transparent; copy forced to light text on the dark strip.
- Promo slider theme split: light mode = light surface + inverted pattern; dark mode = charcoal art; text/CTA/dots follow each theme.

### Become-seller KYC thumb types

- `SellerKycDocThumb`: plain `<img>` for blob previews; no sync `setState` in the effect (loading derived from `forUrl` vs `fileUrl`) to satisfy React’s cascading-render rule.

### Promo slider dynamic images / product URLs

- Default slides use distinct images and `/shop/{slug}` CTAs; uploaded `/uploads/…` art renders on the storefront.
- CMS (admin/super_admin) can edit slides, images, and product links via home blocks.

### Promo banner slider motion

- `PromoBannerSlider`: real slide motion via Web Animations API (site disables framer-motion + CSS keyframes) — exit/enter, staggered copy/CTA, product rise + idle float, autoplay progress on the active pill; respects `prefers-reduced-motion`.
- `globals.css`: exempt `[data-promo-progress]` so the pill fill can animate.

### Footer Become a seller link

- `lib/storefrontLinks.ts`: add `become-seller` to known top segments so Footer CMS href `/become-seller` is not rewritten to `/shop?category=become-seller`; also remap that mistaken shop query back to `/become-seller`.

## 2026-11-17

### Become a seller storefront + footer

- Footer: dropped fallback Quick Links → `/shop`; Customer care includes Become a seller → `/become-seller`.
- `/become-seller` multi-step flow (account → verify → shop → docs → fee terms) via `BecomeSellerContent` + `lib/validators/becomeSeller.ts`; en/bn copy.
- KYC thumbs load via authenticated BFF blob URLs (`SellerKycDocThumb`) — not public `/uploads`.

### Local Docker mail + SMS catcher (workspace)

- Root `docker-compose.db.yml` / `pnpm docker:db` (+ `docker:dev`): Mailpit + SMS catcher for storefront email/phone OTP testing while apps run via `pnpm dev`. See root README.

### CSRF + Google reCAPTCHA on login/register

- `LoginForm` / `SignUpForm`: shadcn Form + Zod; fetch CSRF + captcha-config; pass `csrfToken` / `captchaToken` through Auth.js; v2 widget or v3 execute.
- `lib/csrf.ts`, `lib/recaptcha.ts`, `components/auth/RecaptchaField.tsx`; `auth.ts` forwards tokens to the API with `X-CSRF-Token`.
- BFF `/api/backend` forwards CSRF header and Set-Cookie; `authErrors` maps `CSRF_*` / `CAPTCHA_*`.

### Shop grid/list view — swap animation

- `types.ts`: from `md` up, grid4 / grid3 / grid2 map to **4 / 3 / 2** columns.
- `ShopProductGrid.tsx` + `globals.css`: **View Transitions** morph between 2/3/4 cols; list↔grid uses staggered fade/rise keyframes; VT names only during morph (won’t clip hover Cart/Buy).
- `ShopToolbar.tsx`: active layout button scales/highlights smoothly.

### Shop product cards — mobile Cart / Buy + NEW badge

- `ShopProductCard.tsx`: phone Cart/Buy are equal `grid-cols-2` twins (`h-10`) with short **Cart** / **Buy** labels; NEW badge is a small rounded pill on mobile; wishlist/quick-view hits are `size-9` on phone.

### Header hamburger — animated left drawer

- `Header.tsx`: mobile menu uses Vaul **left** Drawer (slide in/out); app-style rows (`min-h-12`, active tint), sticky auth footer, safe-area padding.
- `CategoryBrowseMenu` / `AccountMenu` mobile: rounded-2xl CTAs, Login icon, denser touch targets.
- `drawer.tsx`: left panel `rounded-r-3xl` + soft side shadow.

### Shop filters — floating FAB + shadcn Drawer

- `vaul` + `components/ui/drawer.tsx`: animated shadcn Drawer (supports right/left/top/bottom).
- `globals.css`: allow Vaul `[data-vaul-drawer]` / overlay keyframes (site `animation: none` was killing slide).
- `ShopFilterFab.tsx`: compact phone FAB (`h-9`, 12px type) bottom-center above the tab bar.
- `ShopFilterSheet.tsx`: **right** drawer at **85%** width with X close, filter menu, clear / show.
- `ShopToolbar.tsx`: filter chip removed (FAB only on mobile).

### Shop filters — right Sheet drawer + mobile chip

- `components/ui/sheet.tsx`: shadcn-style Sheet (Dialog-based) with right/left/top/bottom sides (kept for reuse).

### Mobile-app chrome — bottom tabs + hide on scroll

- `hooks/useScrollChrome.ts`: shared hide-on-scroll-down / show-on-scroll-up for sticky chrome.
- `components/home/MobileAppTabBar.tsx`: fixed phone tab bar (Home · Shop · Cart · Account); cart badge + login vs account link.
- `Header.tsx`: uses the hook; compact mobile app-bar padding; renders the tab bar; both hide/show together.
- `app/page.tsx`: home `<main>` bottom padding clears the tab bar; `ScrollToTopButton` lifts above it on mobile.
- i18n `mobileNav.*` (en/bn); `AGENTS.md` folder notes.

### Upgrade Next.js 16.4.4 → 16.4.6

- `package.json`: `next` and `eslint-config-next` bumped to **16.4.6** (latest stable LTS patch — route-handler compression, Turbopack GC fixes).
- `AGENTS.md`: stack version note updated.

## 2026-11-15

### Store pages — short description only; search tags

- `/stores` cards and `/stores/[slug]` hero show the store **short description** only (no owner name; tagline not used as the public blurb).
- Header search shop hits show description when present; search matches API `search_tags`.

### Footer Find It Fast — All stores

- `Footer.tsx` + `i18n` en/bn: Find It Fast includes **All stores** → `/stores` (and injects the link if site chrome nav omitted it).

### Guest cart cookie lasts 1 year

- `lib/guestCartCookie.ts`: `GUEST_CART_MAX_AGE_SEC` 30 days → 1 year (encrypted `nyn_cart` Max-Age + JWT `exp`).
- `lib/cartUiCookie.ts`: header badge cookie `niyenin-cart-ui` Max-Age matched to 1 year so SSR count/total stay in sync.

## 2026-11-13

### Local `.env.dev` for `pnpm dev`

- Restored `.env.example` (was missing) with localhost URLs, `AUTH_SECRET`, optional app keys, `PROXY_IP_SECRET`, and `REVALIDATE_SECRET`.
- Added gitignored `.env.dev` for local storefront against `backend-api` on `:8001` (shared revalidate / proxy secrets with the API).

## 2026-11-10

### Extend customer login 1 year + stop account 503 on slow refresh

- `auth.ts`: shared `SESSION_MAX_AGE_SEC` (1 year) on Auth.js `session`, `jwt`, and `cookies.sessionToken` so the browser cookie cannot expire earlier than the JWT.
- `auth.ts`: login/refresh fetch timeout lowered from 12s → 5s so hung overnight refresh fails inside Vercel’s ~10s budget instead of returning **503** on `/account` (layout still calls `auth()`).

## 2026-11-09

### Tailwind canonical spacing classes (px → scale)

- Replaced suggestable arbitrary sizes like `w-[150px]` → `w-37.5`, `size-[88px]` → `size-22`, `text-[14px]` → `text-sm` across account + 50+ storefront components (332 replacements). Values that are not on the 4px scale (e.g. `text-[13px]`) stay as arbitrary.

### Account “Back to shop” text invisible until hover

- `AccountProfile.tsx`: secondary button used hardcoded `bg-white` while `text-text-primary` is light in dark mode (white on white). Switched to `bg-bg-surface` so the label stays readable unhovered.

### Fix account profile stuck on “reloading” after overnight login

- Root cause: `/account` was a server page that called `auth()` again; after the access JWT expired (~1h), that refresh could hang with no timeout while the client sidebar (Redux) still rendered — profile name/image looked stuck loading; logout cleared the bad session.
- `app/account/page.tsx`: client page paints from SSR-seeded Redux + `useSession` (same pattern as orders/addresses); `proxy.ts` still guards the route.
- `auth.ts`: 12s timeout on login/refresh fetches; reject incomplete refresh payloads so we don’t wipe the refresh token.

### Fix CMS nav 404s (`/automotive`, `/appliances`, `/super_deals`)

- Root cause: Dashboard header/footer links stored bare paths with no App Router page; Next RSC prefetch logged `GET …?_rsc=… 404`.
- `lib/storefrontLinks.ts`: normalize `/category/:slug` and unknown single-segment paths to `/shop?category=…` before `<Link>` (stops prefetch 404s).
- `next.config.ts`: redirects for the three live broken paths plus existing legacy seeds.
- Backend `DEFAULT_NAV_SEED` now uses `/shop?category=…` (and real care URLs) for new installs.

### Product page Login / Account when guest

- `AccountMenu`: Login/Sign up keep `?next=` as the current product/shop path so after sign-in you return here (not a bare bounce to `/account`).
- `Footer`: guest “My Account” / orders / wishlist go to `/login?next=…` instead of hitting protected routes first.
- `AuthHydrator`: do not clear the SSR-seeded user while Auth.js status is still `loading` (stopped the header flipping to Login on product pages).
- `logoutSession`: also call client `signOut` so SessionProvider matches the cleared cookie.

### Keep login + cart count on reload (SSR cookies)

- Theme switch was already cookie-based; the “logged out / cart loading” flash on reload came from client-only hydration waiting on `useSession` + cart API.
- `app/layout.tsx`: read Auth.js session via `auth()`, seed Redux `authUser` / `authReady`, pass `session` into `AuthSessionProvider`.
- `lib/cartUiCookie.ts` + `ConnectionBanner` / `CartHydrator`: keep a small readable `niyenin-cart-ui` cookie (`count|subtotal`) so the header badge/total paint on SSR; guest encrypted cart count is a fallback.
- `store/store.ts`, `StoreProvider`, `cartSlice`, `Header`: preload preview numbers; `selectCartHeaderReady` skips the pulse when a cookie seed exists.
- `AGENTS.md`: document Auth.js cookie + cart UI cookie seeding.

## 2026-11-08

### Seal localStorage caches (login stays in httpOnly cookie)

- Login user/tokens already use httpOnly `rm_session` — never localStorage. `authSlice` now scrubs legacy plaintext keys via `scrubLegacyAuthLocalStorage` (incl. stray `mc-auth`).
- `lib/secureLocalStorage.ts`: sync seal (`niy1.` + XOR) so DevTools no longer shows readable JSON.
- Migrated cart / wishlist / site-chrome / contact details / recent search to sealed reads/writes (auto-upgrades old plaintext on first read).
- Theme (`niyenin-theme`) stays plain — not PII; cookie already drives SSR.

### Fix dark-mode flash on reload (deploy-ready)

- Root cause: SSR HTML had no `dark` class while `/theme-init.js` loaded after paint → ~1s light flash.
- `lib/theme.ts` + `ThemeProvider`: persist theme in **cookie + localStorage**.
- `app/layout.tsx`: read cookie on the server and put `dark` on `<html>` immediately; blocking inline head script syncs cookie/localStorage before paint.
- `body` uses `bg-bg-base text-text-primary` so first paint matches the theme tokens.

### Homepage + product SEO square (search + AI crawlers)

- `config/site.ts` + API `publicSiteSettings` defaults: home title ≥30 chars (`Niyenin Retail Market | Electronics & Gadgets Online`); clearer Bangladesh-focused description/keywords; default URL `www.niyenin.com`.
- `app/layout.tsx` + `lib/seoTitle.ts`: prefer long-enough titles so short dashboard leftovers are replaced.
- `app/page.tsx`: absolute home metadata, `WebPage` JSON-LD, single `sr-only` H1; hero promo demoted to `h2` in `HeroBanner.tsx`.
- `app/shop/[slug]/page.tsx`: richer product titles, `WebPage` + Product `mainEntityOfPage` JSON-LD via `JsonLd`.
- `app/robots.ts`: explicit allow for GPTBot, Google-Extended, ClaudeBot, PerplexityBot, Bytespider, etc.
- `public/llms.txt`: short site guide for AI assistants.

### Account soft mint hero + SVG decor

- `AccountProfile.tsx` + `AccountBannerIcons.tsx`: banner uses 3 color layers (pale mint base, seafoam wash, user watermark SVG), design color coding, and custom SVG crown/mail/camera/arrow/Google icons.
- Banner dark mode: deep green layers (`#14361c` / `#184626`) instead of staying mint-white; badges/buttons use surface tokens.
- `AccountBannerArt.tsx`: clean soft mint wash (light) / deep green (dark) — no busy circle layers; quiet watermark; Log out bottom-right.
- Built-in avatar presets enlarged (`size-12` / `sm:size-14`); banner icons bumped up.
- `AccountDecor.tsx`: soft SVG ID card / phone-shield / padlock (gradients + drop-shadow filters).
- `lib/validators/customerAuth.ts`: client `findUnsafeInputReason` now mirrors API JS/PHP code payload checks.

### Account page sidebar layout (design match)

- `AccountSidebar.tsx`: left column with avatar, provider/status badges, nav (Profile / Orders / Addresses / Wishlist / Logout), and Browse Shop promo.
- `account/layout.tsx`: sidebar + main grid; removed the old horizontal tab bar.
- `AccountProfile.tsx`: solid green Customer Profile hero, avatar presets + upload, personal details with ID-card decor.
- `AccountVerification.tsx` / `AccountPassword.tsx`: section decorations; drop nested top margin (gap from parent).
- `AccountDecor.tsx`: lightweight SVG marks (ID card, phone shield, padlock).
- Orders / addresses / loading: drop nested containers so they sit in the shared account shell.

### Google Sign-In production `origin_mismatch`

- Root `DEPLOY.md`: document Google Cloud **Authorized JavaScript origins** (`https://www.niyenin.com`, `https://niyenin.com`, localhost). Error 400 is a Console config miss, not storefront code.

## 2026-11-07

### Shop infinite scroll: products append + product loading icon

- `useShopCatalog.ts`: stop discarding page-2+ API results when `requestId` raced (double observer / Strict Mode). Filter changes use a generation counter; load-more uses a sync in-flight lock and always clears loading state. Verified `/api/backend/products?page=2` appends (23/23).
- `ShopProductGrid.tsx` + `ShopPageContent.tsx`: product Package + spinner loading icon (and skeletons on load-more) instead of plain text.

### Global back-to-top button

- `ScrollToTopButton.tsx` mounted in root `layout.tsx`: bottom-right control appears after scrolling (~420px) on every route.
- Removed the duplicate button from `ProductPageContent.tsx`.

### Sticky header chrome (logo, ad, cart, nav)

- `Header.tsx`: sticky block is logo + promo ad + cart/wishlist/theme + primary nav (TopBar is skipped and scrolls away). Scroll down hides the chrome; scroll up / back to top shows it again. Stays visible while the mobile menu is open.

### Privacy policy page for Meta App Review

- `src/app/privacy-policy/page.tsx`: storefront page from `GET /api/pages/privacy` (editable defaults).
- `lib/contentPages.ts`, i18n `en`/`bn`, footer + signup links to `/privacy-policy`.
- Shows Meta deletion confirmation when `?deletion_code=` is present.

### Geist Sans as the storefront UI font

- `src/app/layout.tsx`: replaced Poppins with Vercel **Geist Sans** (`geist/font/sans`). Hind Siliguri stays for Bengali glyphs.
- `src/app/globals.css`: `--font-sans` uses `--font-geist-sans` then Bengali fallback.
- Dependency: `geist`.

## 2026-11-03

### Deploy readiness: lint clean + zod patch

- Lint: fixed React Compiler violations (`ThemeProvider` → `useSyncExternalStore`, `StoreProvider`, `ConnectionBanner`, shop refs, `sessionToken` rename, next-auth d.ts).
- `package.json`: `zod` ^4.6.7 (GHSA-mrhx-c7xc-m3w5). Production `next build` OK.

### Account built-in avatar presets

- `AccountProfile.tsx`: “Or choose a built-in avatar” grid (same presets as dashboard); upload still available.
- `avatarPresets.tsx` (copied), `AccountMenu.tsx`: show preset in header when no uploaded photo.
- Backend `PATCH /api/auth/me` accepts `avatar_preset` (clears uploaded avatar).

### Dark theme persists across reload

- `ThemeProvider.tsx`: wait until localStorage is read before writing it back — the default `"light"` state no longer overwrites a saved `"dark"` preference on reload / Strict Mode remount.

### Account avatar sync, password, theme script

- `layout.tsx` + `public/theme-init.js`: theme anti-FOUC via `next/script` `beforeInteractive` (fixes React 19 inline `<script>` console error).
- `AccountProfile.tsx` / `AccountMenu.tsx` / `AuthHydrator.tsx`: after avatar/profile updates call `useSession().update({ backendUser })` so header avatar updates without logout; Image icon replace “Photo”.
- `AccountPassword.tsx` + validators: set/change password; Google users optional first password; email users keep current-password required.
- `api.ts`: `has_password` on `ApiUser`.

### Footer dashboard CTA as plain link

- `Footer.tsx`: “Go to Dashboard” is a simple text link with a Lucide `LayoutDashboard` icon (no green button chrome).

### Session backendUser typing for Auth.js client

- `types/next-auth.d.ts`: also augment `@auth/core/types` (and JWT) so `getSession()` / `useSession()` see `backendUser` — Auth.js types Session from core, not only `next-auth`.

### Login welcome copy + SignUp signIn typing

- `LoginForm.tsx`: short “Sign in to your account” under Welcome.
- `SignUpForm.tsx`: pull register fields out of `validated.data` before `signIn` (clears async-callback type errors on first/last name).

### pnpm 12 workspace + eslint 10

- Removed nested `pnpm-workspace.yaml` / `pnpm-lock.yaml` (settings live only at repo root).
- `package.json`: `eslint@10.14.0`, `packageManager` → `pnpm@12.15.0`.
- Root workspace: `peerDependencyRules` so Next’s eslint plugins accept eslint 10.

### Fix insertBefore NotFoundError (boot bar + theme)

- `BootProgress.tsx`: stop calling `bar.remove()` on the React-owned `#rm-boot-bar` (caused `insertBefore` NotFoundError on re-render/HMR).
- `ThemeProvider.tsx`: drop `useServerInsertedHTML`; export `THEME_INIT_SCRIPT` for the root layout.
- `layout.tsx`: inject theme anti-FOUC script from the Server Component `<head>`.
- `globals.css`: hide finished boot bar with opacity/visibility only.

### Login form: simple Welcome heading

- `LoginForm.tsx`: replaced “Customer login” + staff/dashboard role copy with a plain “Welcome” heading; staff-role reject message is generic (“Invalid email or password”).

### Footer mobile bottom bar layout

- `Footer.tsx`: social icons and payment badges stay on one row on phones (removed `max-w-[13.5rem]` / `%` basis that forced uneven wraps); tighter gaps; full-width dashboard CTA on small screens.

### useWishlist uses Redux auth (no useSession)

- `useWishlist.ts`: read login state from Redux (`selectAuthUser` / `selectAuthHydrated`) instead of next-auth `useSession`, so shop cards no longer throw “must be wrapped in a SessionProvider” during SSR/HMR.
- `authSlice.ts`: exported those selectors (same pattern as AccountMenu).

### ThemeProvider without next-themes script warning

- Replaced `next-themes` with a small custom `ThemeProvider` / `useTheme` that injects the anti-FOUC init via `useServerInsertedHTML` (no client `<script>` → no React 19 console error).
- `ThemeToggle.tsx` imports `useTheme` from `@/components/providers/ThemeProvider`; removed `next-themes` dependency. Same `niyenin-theme` localStorage key and `class` on `<html>`.

### Remove layout `<script>` boot bar (React 19)

- `layout.tsx`: dropped inline `<head><script>` that triggered “Encountered a script tag while rendering React component”.
- Reload bar is now SSR DOM `#rm-boot-bar` + CSS (`.rm-boot-bar`) finished by client `BootProgress.tsx` (exports `BOOT_BAR_ID`; removed casing-clash `bootProgress.ts`).
- `NavigationProgress.tsx` / `AGENTS.md`: note the new reload path.

### Filter sheet mobile footer buttons

- `ShopFilterSheet.tsx`: equal `grid-cols-2` footer actions, single-line labels (`Clear all` / `Show products`), taller tap targets — no wrapped “Clear all filters” clipping.
- `en.ts` / `bn.ts`: added `shopPage.clearAll` short label for the sheet.

### Filter sheet Lenis scroll + boot Script warning

- `ShopFilterSheet.tsx`: `data-lenis-prevent` on the dialog/scroll pane so mouse wheel works inside filters; lock `html`+`body` overflow while open; `touch-pan-y` / `overscroll-y-contain`.
- `src/app/layout.tsx`: boot progress runs from an inline `<head><script>` instead of `next/script` `beforeInteractive` (fixes React 19 “script tag while rendering” console error on shop and other pages).

### Shop mobile list/grid cards + filter sheet scroll

- `ShopFilterSheet.tsx`: fixed sheet height (`h-[min(92dvh,820px)]` + `overflow-hidden`) so the middle pane scrolls brands/tags on phones; sticky footer actions.
- `ShopProductCard.tsx`: mobile list is a compact horizontal row (thumb + stacked actions/buy); grid cards tighten padding, shorten review label, keep wishlist/quick-view only on the image, and put buy buttons in normal flow on touch (no stuck hover lift).
- `types.ts` / `ShopPageContent.tsx`: slightly tighter mobile grid gaps; filter bar polish.

### Next.js upgrade to 16.4.4 + middleware → proxy

- Ran `pnpm dlx @next/codemod@canary upgrade latest` — already on / bumped to `next@16.4.4`, `eslint-config-next@16.4.4`, React `19.3.1`, matching `@types/react*`.
- Ran `middleware-to-proxy`: `src/middleware.ts` → `src/proxy.ts` (`export async function proxy`); matchers and redirects unchanged (`/account`, `/wishlist`, `/login`, `/register`, `/auth/*` → `/login|/register`).
- Route audit: app pages already use async `params` / `searchParams` (`Promise<…>` + `await`); API `params` already async. No route path or page URL changes required. `pnpm type-check` passes.
- `AGENTS.md`, `SECURITY_AUDIT.md`: point at `proxy.ts` / Next 16.4.4.

### Theme toggle vertical switch with sun/moon icons

- `src/components/home/theme/ThemeToggle.tsx`: vertical pill switch; sun at top / moon at bottom; white thumb slides with brand-primary active icon (no preferences dropdown).

### Theme toggle preferences-style vertical menu

- `src/components/home/theme/ThemeToggle.tsx`: replaced sliding switch with a dashboard-like vertical Preferences menu (Light mode / Dark mode radio rows, brand-primary icons).
- `src/i18n/dictionaries/en.ts` / `bn.ts`: added `themePreferences`, `lightMode`, `darkMode`.
- `public/sw.js`: cache bump `niyenin-pages-v3`.

### Theme toggle solid brand colors

- `src/components/home/theme/ThemeToggle.tsx`: removed sky/amber gradients and decorative stars; track uses solid `brand-tint` / `brand-hover`; white thumb with `brand-primary` sun/moon icons for a cleaner brand look.

### Header theme toggle with sun/moon animation

- `src/components/home/theme/SunIcon.tsx`, `MoonIcon.tsx`, `ThemeToggle.tsx`: filled sun/moon with explicit px sizes; CSS day↔night sky, track icons, sliding thumb with cross-fade rotate (no framer — icons always paint); uses `resolvedTheme`.
- `src/components/home/Header.tsx`: uses `<ThemeToggle />`.
- `public/sw.js`: cache bump `niyenin-pages-v2` so clients drop the old header toggle bundle.

### Footer drops Sell & Manage; bottom Dashboard button

- `src/components/home/Footer.tsx`: removed Sell & Manage column; grid is Brand (4) + Find (2) + Care (2) + Weekly (4); bottom bar adds a **Go to Dashboard** button (`bg-brand-primary`, plain `/login` via `resolveStorefrontHref`) between social icons and payments.
- `src/i18n/dashboardCta.ts` (new): locale CTA labels for the footer dashboard button (avoids stale `Dictionary` cache still typing `sellAndManage`).
- `src/i18n/dictionaries/en.ts` / `bn.ts`: `goToDashboard` on footer; `Dictionary` omits `sellAndManage` and requires `goToDashboard`.

## 2026-11-02

### Footer mobile social icons + single dashboard login

- `src/components/home/Footer.tsx`: keep all footer content inside the shared `container mx-auto` (same as Header); mobile bottom bar stacks copyright / social / payments with wrap so icons do not overflow.
- `src/lib/storefrontLinks.ts`: any `dashboard` / `dashboard:*` href resolves to plain dashboard `/login` (no role query).

### Local MySQL-only Docker Compose

- Root `docker-compose.db.yml`, `package.json` `docker:db`, and `README.md`: DB + phpMyAdmin only with volume `retail_market_mysql_data` for WSL local-dev.

## 2026-10-30

### Deploy docs note Redis for API rate limits

- Root `DEPLOY.md`: optional `REDIS_URL` on the API for shared rate limits / public GET cache (empty on Spaceship).

### Product and store image wells in dark mode

- Shop cards, store directory logos, store/brand showcase product cards, PDP thumbs, quick view, and zoom: keep a white image well in light mode, and use `bg-bg-subtle` in dark mode so the card no longer flashes a bright white plate.

### Dev uses Webpack when Turbopack native SWC is blocked

- `package.json` `dev`: `next dev --webpack --port 3000`. On this Windows machine Application Control blocks `@next/swc-win32-x64-msvc`, so Turbopack exits and the storefront never listens on :3000.

### Product image wells aligned (shop, brand, store)

- Shop cards (`ShopProductCard.tsx`), brand/store showcase cards (`ShowcaseProductCard.tsx`), PDP / quick view / related thumbs: product photos use a white square well with `object-contain object-center` so studio shots (white backgrounds) no longer float in dark `bg-subtle` letterboxing.
- Removed double padding on shop grid image links; thumbs fill the well edge-to-edge.
- Stores directory logos (`StoresPageContent.tsx`): white well + centered contain.

### Header chrome cache + product rich text

- `StoreProvider` / `store.ts` / `siteChromeSlice.ts` / `siteChromeCache.ts`: seed header/footer/topbar chrome from the layout payload on first paint, and keep a `localStorage` copy (`niyenin.site-chrome.v1`) so reloads do not flash empty/fallback nav.
- `Header.tsx`: pulse skeletons for theme toggle, cart total, and nav while those pieces are not ready; theme storage key `niyenin-theme`.
- `CartHydrator.tsx`: restore the last cart from cache right away so the header total can leave the skeleton sooner.
- Product short blurb vs TipTap body: `shortDescription` (plain) + `description` (HTML) in `types.ts` / `products.ts`. PDP, cards, and quick view show the plain blurb; the description tab uses `SafeHtml` (`safeHtml.ts` + `SafeHtml.tsx`) with allow-list sanitize + `dangerouslySetInnerHTML`. Meta description strips HTML tags.

### Dropped legacy API host wpseemol.site

- `next.config.ts`: production API fallback and image host is `https://api.niyenin.com` only. Removed `https://niyenin-api.wpseemol.site`.
- Root `DEPLOY.md`: storefront / dashboard env examples use `api.niyenin.com` and the niyenin.com app domains.

### Production domains on niyenin.com

- `.env.prod`: `NEXT_PUBLIC_API_URL` → `https://api.niyenin.com`, `NEXT_PUBLIC_APP_URL` → `https://www.niyenin.com`, `NEXT_PUBLIC_DASHBOARD_URL` → `https://dashboard.niyenin.com`.

## 2026-10-25

### Account page kept a logged-in shopper

- `src/lib/sessionToken.ts`, `src/middleware.ts`: on HTTPS the login cookie is `__Secure-authjs.session-token`. The account and wishlist guard was looking for the name used on localhost, so a signed-in shopper was sent to `/login?next=/account`. The public and secret API keys are not involved in that redirect.
- `src/app/api/backend/[...path]/route.ts` reads that same cookie.
- `src/components/providers/AuthHydrator.tsx`: a session whose refresh already failed no longer leaves the name in the menu.

### API connection caption removed

- Login, sign-up, and the account page no longer show “API connected”, including while the storefront runs in dev mode.
- Removed `src/components/ApiHealthBadge.tsx` and `fetchHealth` from `src/lib/api.ts`. `src/components/auth/AuthShell.tsx` and `src/components/account/AccountProfile.tsx` no longer mount it.

### Product tabs sit under the menu

- `src/components/shop/ProductPageContent.tsx`: specification, description, FAQ, and review stay pinned while the page scrolls, directly under the site menu instead of a tall empty gap. Related products use the same offset.
- English and Bangla dictionaries: those tab labels.

### Shop filters on a phone, and pages you opened stay available offline

- `src/components/shop/ShopPageContent.tsx`, `ShopFilterSheet.tsx`, `ShopSidebar.tsx`, `ShopToolbar.tsx`, `ShopProductCard.tsx`, `types.ts`: on a phone the filters open in a full sheet with larger tap targets, the product grid starts at two columns, and the toolbar keeps sort plus a shorter set of layout buttons.
- `public/sw.js`, `src/components/providers/OfflineCache.tsx`, `src/app/offline/page.tsx`, `src/app/layout.tsx`, `next.config.ts`: a service worker stores successful page and read responses. A page you already opened loads again without a network. An address you never opened shows a short offline page in the current language.
- `src/components/shop/useShopCatalog.ts`, `ShopProductGrid.tsx`: a filter refresh that fails while offline keeps the products already on screen.
- English and Bangla dictionaries, `AGENTS.md`.

### Offline browsing stays friendly

- Redux keeps a connection flag plus the cart and wishlist. Offline cart edits stay on this device and sync when the browser is online again. A banner explains both states.
- `src/store/connectionSlice.ts`, `src/store/cartSlice.ts`, `src/store/cartCache.ts`, `src/store/wishlistCache.ts`, `src/components/providers/ConnectionBanner.tsx`, `CartHydrator.tsx`, `WishlistHydrator.tsx`, `src/hooks/useWishlist.ts`, `src/app/layout.tsx`, and the English and Bangla dictionaries.

### Storefront permission policy

- `next.config.ts`: the page allows `unload` and clipboard read/write on this site. Camera, microphone, and location stay blocked. This matches the dashboard and stops Chrome’s “unload is not allowed” console line.

### Storefront console 401 and 404

- `src/app/api/backend/[...path]/route.ts`: the signed-in cart and wishlist calls now read the https session cookie, so those requests are no longer sent without a token.
- `next.config.ts`: old menu addresses (`/blog`, `/category/laptops`, `/shop/product/1`, and the other footer links) redirect to pages that exist.
- Home header, footer, and product blocks no longer point at those missing addresses.
- Cart and wishlist loaders skip the account API when the session is already expired.

### Storefront proxy accepts an empty visit response

- `src/app/api/backend/[...path]/route.ts`: a 204 from `/api/analytics/visit` is returned with no body. Passing that empty body into `NextResponse` made the beacon a 500. A missing session token no longer fails the proxy.

### `.env.dev` and `.env.prod`

- `.env.dev`, `.env.prod`: local values and live values are separate. `.env` and `.env.local` no longer hold those values.
- `next.config.ts`: `next dev` loads `.env.dev`. `next build` and `next start` load `.env.prod`. A value already set on Vercel is kept.
- `.env.example`, `AGENTS.md`: the two file names. The example `AUTH_SECRET` line is its own line again.

### API keys stay on the server

- `src/lib/api.ts`, `src/lib/session.ts`, `src/auth.ts`, `src/app/actions/auth.ts`: server calls send `X-Public-Key` and `X-Api-Secret` from `API_PUBLIC_KEY` and `API_SECRET_KEY`.
- Catalog, content, sitemap, visit beacon, and social-login fetches go through the Next.js proxy when they run in the browser, so the secret is not in the page.
- `.env.example` and `AGENTS.md` document the two server-only names.

### Vercel install and live product images

- `pnpm-lock.yaml`: refreshed so it matches `package.json`. Vercel’s frozen `pnpm install` was failing because this copy still listed Next.js 16.3.5 and was missing newer dependencies.
- `next.config.ts`: product images may load from the live API `/uploads` host. On Vercel, that host is the API URL when `NEXT_PUBLIC_API_URL` is not set. File tracing no longer points at the parent folder, which is not part of a frontend-only upload.

### Cart images on a local production server

- `next.config.ts`: the image optimizer may fetch loopback API hosts (`localhost`, `127.0.0.1`, `::1`) during `next start`. A public media host stays blocked. Standalone output is only for Docker (`NEXT_STANDALONE=1`), so `pnpm run start` no longer warns that `next start` cannot serve it.
- `Dockerfile`: the image build sets `NEXT_STANDALONE=1`. The dashboard URL default is port 4173.

### Dashboard link port

- `src/config/site.ts`, `.env.example`: the staff dashboard URL defaults to `http://localhost:4173`. Port 5173 cannot be bound on Windows (reserved range 5141–5240).

## 2026-10-24

### Vercel deploy and shopper IP

- `DEPLOY.md` (repo root): this app is hosted on Vercel for now. `next.config.ts` skips the Docker `standalone` output when `VERCEL` is set, and sends HSTS, `nosniff`, frame, and referrer headers.
- `src/lib/clientIp.ts`, `src/auth.ts`, `src/lib/session.ts`: server calls send the shopper IP with `PROXY_IP_SECRET`. The value is not public.
- `src/app/api/backend/[...path]/route.ts`: the proxy no longer forwards `X-Forwarded-For`.
- `.env.example` documents `PROXY_IP_SECRET`. `AGENTS.md` points at the deploy guide.

### Infinite scroll product hover

- `src/components/shop/ShopProductGrid.tsx`: infinite scroll uses the same product grid as numbered pages. Cards stay in normal flow, so a hovered card and its buy buttons sit above the next row and no longer cover the footer. The next batch loads when the end of the list nears the screen.

### Shop page size only on numbered pages

- `src/components/shop/ShopToolbar.tsx` and `src/components/shop/ShopPageContent.tsx`: the “Show” page-size menu is only on numbered pages. Infinite scroll shows how many products are on screen (`Showing 24 of 120 products`) and keeps sort and layout.
- `src/app/shop/page.tsx`: infinite scroll ignores `?per_page=` and always loads the site’s batch size.

### Shopper login page

- `src/components/auth/LoginForm.tsx` and `src/lib/authErrors.ts`: the storefront login page no longer links to the dashboard. Only shoppers can sign in here. Staff who try are told to use the dashboard, without a URL.
- `src/app/(auth)/layout.tsx` and `src/components/auth/AuthShell.tsx`: the left side of the login and create-account card keeps the welcome text and shows the photo from site settings (`login_image`). The form stays on the right. Until a photo is uploaded, the green welcome panel stays.

### Shop pagination: numbered pages or infinite scroll

- `src/app/shop/page.tsx`: the shop asks the API for one page (`products_per_page`, or `?page=` in numbered mode) instead of a fixed batch of 48.
- `src/components/shop/useShopCatalog.ts`: filter, sort, price, and brand changes load that page from the API. Infinite scroll appends the next page and remembers the loaded pages plus scroll position in `sessionStorage` (up to 8 pages).
- `src/components/shop/ShopProductGrid.tsx`: numbered pages render a normal grid. Infinite scroll virtualizes rows with `@tanstack/react-virtual` and does not move the window scroll, so Lenis smooth scrolling does not snap the page back to the top.
- `src/components/shop/ShopPagination.tsx`: numbered pages show a short window (page 1, neighbors, last) when there are many pages.
- `src/lib/products.ts`, `src/lib/siteSettings.ts`, `src/i18n/dictionaries/en.ts`, `bn.ts`: catalog query helper, `shop.pagination_mode`, and loading copy.

### Wholesale orders need a verified account

- `src/components/bulk/BulkOrderPageContent.tsx`: guests see a sign-in gate. Signed-in customers must have a verified email and mobile number before the order form opens. Those two fields stay locked to the account. Products can be browsed by category, searched, and added with a quantity stepper. A saved address can fill the delivery fields.
- `src/i18n/dictionaries/en.ts` and `bn.ts`: copy for the sign-in gate, verification checklist, and product picker.

## 2026-10-23

### Wholesale order page

- `src/app/bulk-order/page.tsx` and `src/components/bulk/BulkOrderPageContent.tsx`: customers can search products, set quantities, and place one wholesale order. The shop cart and checkout are unchanged.
- `src/lib/validators/bulkOrder.ts`: shadcn Form schema (safe strings, phone, up to 100 lines).
- `src/i18n/dictionaries/en.ts` and `bn.ts`: `nav.wholesale` and `bulk` copy.
- `src/components/home/Header.tsx`: Wholesale / পাইকারি link in the desktop and phone menus.
- `src/app/account/orders/page.tsx`: wholesale orders show a Wholesale label.

### Allow Next.js to optimize object-storage images

- `next.config.ts`: `NEXT_PUBLIC_MEDIA_URL` is no longer limited to `/uploads/**`. The allowed path is the URL's own prefix (for example `/niyenin-media/**` when media is on MinIO or R2). API uploads stay on `/uploads/**`.

## 2026-10-22

### Production Docker stack

- `Dockerfile`: the health check uses Node, because the Alpine image has no `wget`.
- `next.config.ts`: `outputFileTracingRoot` is the repo root so the image runs `node frontend/server.js`.
- Root `docker-compose.prod.yml`, `.env.production.example`, and `README.md`: production compose with public URLs, `AUTH_SECRET`, and `REVALIDATE_SECRET`. MySQL is not published.

### Top loading bar on reload and page changes

- `src/components/providers/NavigationProgress.tsx`: `nextjs-toploader` draws a green bar at the top when a storefront link changes the page.
- `src/components/providers/bootProgress.ts` and `src/app/layout.tsx`: a small script shows the same bar on a full reload, before React starts.

### Keep only the menu bar sticky

- `src/components/home/Header.tsx`: the logo row (logo, promo, wishlist, cart, theme) scrolls away. The menu bar stays fixed, including the phone menu button and search.

### Empty search shows recent queries, categories, and popular keywords

- `src/components/home/HeaderSearch.tsx`: with an empty query, the left side lists recent searches and categories. The right side lists popular keywords for the selected category and related products with photos. Typed results are unchanged. A photo can be chosen, dropped, or pasted; its preview sits in the search field and a useful file name still runs search.
- `src/lib/search.ts`: loads one product shelf for keywords, related photos, and category covers.
- `src/i18n/dictionaries/en.ts` and `bn.ts`: popular searches, related products, and empty-category copy.

### AliExpress-style search dropdown

- `src/components/home/HeaderSearch.tsx`: focusing search opens an 80% wide dropdown under the bar (search history, a discover list, and category image tiles). Typed results stay in that panel. The full-screen overlay is gone.
- `src/components/home/Header.tsx`: passes catalog categories into both search fields. Category tiles use the category image, or a product photo from that category when none is uploaded.
- `src/lib/validators/searchImage.ts`: image search trusts file bytes, accepts common JPEG labels and `.jfif`, and allows photos up to 5 MB. The file still stays in the browser. The panel stays open when the file dialog closes.
- `src/lib/search.ts`: suggestion requests ask for 8 products so the result grid can fill the panel.
- `src/i18n/dictionaries/en.ts` and `bn.ts`: labels for search history, discover, other recommendations, and the 5 MB image note.

### Stop header search effects from setting state immediately

- `src/components/home/HeaderSearch.tsx`: client mount uses `useSyncExternalStore` instead of `setState` in an effect. Recent searches and products are read when the panel opens, not inside an effect.

### Full-window header search with recent results and image check

- `src/components/home/HeaderSearch.tsx`: focusing the header search opens a full-window panel with recent searches, recently viewed or suggested products (with images), and live results. Short or unsafe queries show a validation message and are not sent.
- `src/lib/search.ts`: recent-search storage and the suggested-product fetch.
- `src/lib/validators/searchImage.ts`: image search accepts only JPEG, PNG, WebP, or GIF up to 1 MB, checked by magic bytes. The file stays in the browser.
- `src/i18n/dictionaries/en.ts` and `bn.ts`: copy for the new search states.

### Open footer Sell & Manage links in a new tab

- `src/components/home/Footer.tsx`: `FooterNavLink` sets `target="_blank"` and `rel="noopener noreferrer"` on external links (dashboard logins and other off-site hrefs). In-site footer links stay in the same tab.

## 2026-10-16

### Fix VerifyRow setState-in-effect + harden WhatsApp via

- `src/components/account/AccountVerification.tsx`: removed `useEffect` sync for phone / `via` (React “setState in effect” cascading-render error). Profile phone adjusts during render; delivery channel is derived from `phone_channels` + optional user override and clamped to available gateways. Client never posts `via: "whatsapp"` unless WhatsApp is advertised; handles `WHATSAPP_UNAVAILABLE`.

### Fix verification code input + Verify button layout

- `src/components/account/AccountVerification.tsx`: code field and Verify button share one equal-height row (`flex` + `shrink-0`) so they no longer break inside the half-width email/mobile cards; lighter tracking, matched border radius with profile inputs; send-code control height aligned to `h-11`.

### Stop frontend reload / login↔account bounce

- Killed duplicate Next.js processes that were fighting on port 3000 (continuous `✓ Compiled`).
- `src/components/account/AccountProfile.tsx`: sync `initialUser` by field fingerprint, not object reference (SSR/HMR new objects no longer loop setState).
- `src/components/providers/AuthSessionProvider.tsx`: `refetchOnWindowFocus={false}` / `refetchWhenOffline={false}` so session polls don’t flip auth.
- `src/auth.ts`: once `RefreshTokenError` is set, stop retrying refresh (stopped middleware bouncing `/account` ↔ `/login?next=/account`).
- `src/components/providers/AuthHydrator.tsx`: depend on a stable user key instead of the whole session object.

### Fix account page reload loop from WhatsApp channel sync

- `src/components/account/AccountVerification.tsx`: stopped syncing `via` from `phone_channels` with setState-during-render + object reference compare (that re-fired whenever verification status refreshed). Channel preference now updates in a `useEffect` on the `sms` / `whatsapp` flags only.

### WhatsApp option for mobile verification

- `src/components/account/AccountVerification.tsx`: phone OTP can be sent via WhatsApp or SMS when the API reports `phone_channels`. Prefers WhatsApp when configured; offers “Send via SMS instead” if WhatsApp returns `NOT_ON_WHATSAPP`.

## 2026-10-15

### Bangla product text on the storefront

- `src/lib/products.ts`: Bangla fields on `ApiProduct`; new `localizeProduct(product, locale)` swaps in the Bangla name, short / full description and category / brand / store names (each falls back to English). `toShopProduct` takes a `locale`.
- `src/lib/stores.ts`: Bangla fields on `StorefrontProduct`.
- `src/app/shop/page.tsx`, `src/app/shop/[slug]/page.tsx`, `src/components/wishlist/WishlistPageContent.tsx`, `src/app/stores/[slug]/page.tsx`, `src/app/brands/[slug]/page.tsx`: products are localized for Bangla shoppers. Metadata and JSON-LD stay English (shared URL).

### Bangla store names on the storefront
- `src/lib/stores.ts`: `shop_name_bn` / `description_bn` on store types, `name_bn` on the store page's brand list, and a new `storeText(store, locale)` helper. In Bangla it returns the Bangla name and description when they are set; each one falls back to English on its own.
- `src/app/stores/[slug]/page.tsx`: the store page hero (name and description), breadcrumb, page sections and "brands from this store" chips use the Bangla text. SEO metadata and JSON-LD stay on the English name because the URL is the same for both languages.
- `src/app/stores/page.tsx`, `src/components/store/StoresPageContent.tsx`: directory cards show the Bangla name and description; the page now passes `locale` to the cards.

### Bangla brand names on the storefront
- `src/lib/brands.ts`: `name_bn` / `description_bn` on brand types, plus a new `brandText(brand, locale)` helper. In Bangla it returns the Bangla name and description when they are set; each one falls back to English on its own.
- `src/app/brands/[slug]/page.tsx`: the brand page hero (name and description), breadcrumb, "Shop all" button and page sections use the localized text. SEO metadata and JSON-LD stay on the English name because the URL is the same for both languages.
- `src/app/brands/page.tsx`: directory cards show the Bangla name in Bangla. The A–Z grouping still uses the English name.
- `src/components/shop/ShopSidebar.tsx`, `src/lib/products.ts`: brand filters show `label_bn` in Bangla.

### Bangla category names
- `src/lib/categories.ts`: `name_bn` on category types, plus a new `categoryName(category, locale)` helper that returns the Bangla name in Bangla when one is set, and the English name otherwise.
- `src/components/home/CategoryBrowseMenu.tsx`: the category menu (visible list and screen-reader list) uses `categoryName`.
- `src/lib/products.ts`, `src/components/shop/ShopPageContent.tsx`, `src/components/shop/ShopSidebar.tsx`: category facets carry `label_bn`, and the sidebar shows it when the locale is Bangla.

### Hover animations back
- `src/app/globals.css`: the site-wide "no motion" rule (added 2026-09-29) also set `transition: none !important` on every element, which killed all hover / focus transitions. Transitions are allowed again; they are still turned off for visitors with `prefers-reduced-motion: reduce`. Keyframe animations stay off (spinners excepted) and `DisableMotion` (framer-motion) is unchanged.
- `src/components/shop/ShopProductCard.tsx`: restored the hover classes removed in the wishlist commit — grid card lift + shadow, image zoom (grid and list view), action icons sliding in, purchase panel slide-down, button press / icon pop, saved-heart fade. All respect `motion-reduce`.
- Home: `HeroBanner`, `LaptopRepairBanner`, `PromoBannerSlider`, `BottomBanners`, `BestSellerSection`, `DealsOfTheDay/DealsLeftPromo` (CTA arrows slide on hover); `DealsBannerSection`, `LatestProducts/LatestProductsSection`, `LatestProducts/LatestItemsSidebar`, `ProductGroupsSection`, `Footer` (image zoom); `FeaturedSection`, `TopBrandsSection` (item lift); `TopBar` (social icon scale).
- `src/components/shop/ShopSidebar.tsx`: colour swatches scale on hover.
- `src/components/store/StoresPageContent.tsx`: store cards lift and the banner zooms on hover.

### API health badge hidden in production
- `src/components/ApiHealthBadge.tsx`: renders nothing when `NODE_ENV=production`, so shoppers no longer see "API connected" on the login / sign-up and account pages and production doesn't poll `/api/health`. Still shown in `next dev`.

### Security fixes (FE-01, FE-03, FE-02 partly)
- `package.json`: `next` and `eslint-config-next` 16.3.5 → 16.4.1 (RCE, SSRF and cache-poisoning advisories). `AGENTS.md` version updated. Root `pnpm.overrides` patches `sharp` and `source-map-js`.
- `src/store/cartSlice.ts`: `applyCoupon` is now an async thunk that checks the code with `POST /api/customer/orders/coupon`; hard-coded `SAVE10` / `SAVE20` removed.
- `src/components/cart/CartPageContent.tsx`, `src/components/checkout/CheckoutPageContent.tsx`: coupon fields await the server check (button shows "Checking…"), no longer reveal valid codes in the error text; checkout sends `coupon_code` instead of `discount_amount` and drops the coupon on `COUPON_INVALID`.

### Security re-audit
- `SECURITY_AUDIT.md`: re-checked FE-01 – FE-12; all still open, `pnpm audit` unchanged (10 advisories). Root `SECURITY_AUDIT.md` counts updated (new workspace item WS-01, `shell-quote` via root `concurrently`). No code changed.

## 2026-10-08

### Shop sidebar scrolling fix
- `src/components/shop/ShopSidebar.tsx`: removed the sidebar's inner scroll box (`lg:max-h` + `overflow-y-auto` + `data-lenis-prevent`). It hid Brands / Tags behind a thin scrollbar and, via Lenis' `overscroll-behavior: contain`, stopped the page from scrolling while the cursor was over the sidebar. The sidebar now scrolls with the page; a `ResizeObserver` sets a negative sticky `top` when it's taller than the viewport so it pins by its bottom edge (24 px gap) instead.

### Dynamic shop price range
- `src/hooks/usePriceRange.ts` (new): fetches `GET /api/products/price-range` when search (debounced 300 ms), category or brands change; uses the SSR range until then.
- `src/lib/products.ts`: `fetchPriceRange()` + `PriceRange` type.
- `src/components/shop/ShopPageContent.tsx`: slider bounds come from `usePriceRange`; when bounds change, an untouched handle follows the new bound and a dragged one is clamped into it.
- `src/components/shop/ShopSidebar.tsx`: `priceRangeLoading` prop dims the price card (`aria-busy`) while bounds load.
- `src/app/shop/page.tsx`: dropped the fake `1000` max fallback when the API returns no products.

### Price filter input: no setState in effect
- `src/components/shop/ShopSidebar.tsx`: `PriceInput` resyncs its draft from the `value` prop during render (tracked `syncedValue`) instead of a `useEffect`, fixing the `react-hooks/set-state-in-effect` lint error.

### Shop price filter redesign
- `src/components/shop/ShopSidebar.tsx`: price section is now a card with a "Selected range" readout, thicker track, catalog min/max labels under the slider, ৳-prefixed Min/Max boxes and a Reset link when filtered. New `PriceInput` keeps typing as a draft and applies it on blur / Enter (previously every keystroke was clamped, so typing e.g. 5000 snapped back to the minimum). Max slider now snaps to the true maximum at the end of the track.
- `src/app/globals.css`: `.shop-range` thumb is a larger white handle with a brand ring, hover/focus halo and grab cursor.

### Welcome modal buttons stay on one line
- `src/components/home/HomeWelcomeModal.tsx`: CTA and dismiss buttons use `whitespace-nowrap shrink-0` so their labels no longer wrap onto two lines.

### Security audit
- `SECURITY_AUDIT.md`: new findings tracker (FE-01 – FE-13) from `pnpm audit` + code review; rolled up in the root `SECURITY_AUDIT.md`. No code changed.
- `AGENTS.md`: points to the audit file.

## 2026-10-01

### FAQ & Terms pages

- `src/app/faq/page.tsx`: help centre with green hero, overlapping search, sticky topic nav, accordion or card grid, help box; FAQPage + Breadcrumb JSON-LD.
- `src/app/terms/page.tsx`: terms page with effective / updated / read-time pills, print button, sticky table of contents, numbered sections, back-to-top, help box; WebPage JSON-LD.
- `src/components/content/`: `ContentHero`, `FaqExplorer` (client search / filter), `HelpCta`, `PlainRichText` (paragraphs + `- ` bullets, never HTML), `PrintButton`.
- `src/lib/contentPages.ts`: `fetchContentPage()` (tags `pages`, `page:<key>`). `src/lib/seo.ts`: `faqPageJsonLd`, `webPageJsonLd`.
- `src/i18n/dictionaries/en.ts` / `bn.ts`: `contentPages` strings + `footer.links.terms`.
- `Footer.tsx`: FAQ + Terms links in the bottom bar. `app/sitemap.ts`: lists `/faq` and `/terms` when published and indexable.

### SEO overhaul + brand / store showcase pages
- New `src/lib/seo.ts` (`buildMetadata`, canonical URLs, title template, JSON-LD builders) and `src/components/seo/` (`JsonLd`). `src/app/layout.tsx` emits Organization + WebSite (with SearchAction) JSON-LD and verification meta from the dashboard SEO settings; `src/lib/siteSettings.ts` reads the nested `seo` block.
- `src/app/sitemap.ts` (static pages + stores, brands, products, categories from the API), `src/app/robots.ts` (honours site-wide noindex), new `src/app/manifest.ts`.
- New `src/app/api/revalidate/route.ts`: `POST` with header `x-revalidate-secret` (must equal `REVALIDATE_SECRET`) purges the given cache tags, so dashboard edits show up immediately. Add `REVALIDATE_SECRET` to `.env.local` (same value as the API).
- New `src/components/showcase/` shared by store and brand pages: `ShowcaseTheme` (per-page accent colour → `sc-*` tokens in `globals.css`, readable text colour picked automatically), `AnnouncementBar`, `ShowcaseHero` (banner / split / minimal), `ProductSections` (featured + sortable paginated grid), `InfoSections` (about, contact & social, policies), `ShowcaseReviews`, `ShowcaseSections` (vendor-chosen order), `ShowcaseBreadcrumb`, `DirectoryPage`.
- `src/app/stores/[slug]/page.tsx` rebuilt on the showcase components with per-store metadata (OG image falls back share image → logo → banner; `?sort` pages are noindex), Store + Breadcrumb + ItemList JSON-LD and a "Brands from this store" strip. Removed `src/components/store/StorePageContent.tsx`.
- `src/app/stores/page.tsx` + `StoresPageContent.tsx`: directory layout with pagination; search results are noindex.
- New `src/app/brands/page.tsx` (A–Z directory) and `src/app/brands/[slug]/page.tsx` (brand showcase, "Sold by" store link, Brand JSON-LD). New `src/lib/brands.ts`, `src/lib/showcase.ts`; `src/lib/stores.ts` types extended.
- `src/app/shop/page.tsx` + `ShopPageContent.tsx`: `?brand=` filter for "Shop all" links. `src/config/site.ts`: SEO defaults.
- `src/i18n/dictionaries/en.ts` + `bn.ts`: `showcase` strings (EN / BN).

### Edit / delete your own review
- `src/components/reviews/WriteReviewDialog.tsx`: if the buyer already reviewed the product, the dialog shows their review with its status and **Edit review** / **Delete review** buttons instead of a dead-end message. Edit reuses the form (name, stars, comment, existing photos can be removed, new ones added, max 4). Delete asks in a confirmation modal first.
- Guests still prove ownership with their checkout email or phone. Signed-in customers skip that step: opening the dialog checks their account automatically.
- The dialog now owns its trigger button (`trigger` prop) and calls `onChanged`; `ProductReviews.tsx` reloads the first page of reviews after any create / edit / delete.
- `src/lib/api.ts`: `apiUpload()` takes an optional method (`PATCH` for edits).
- `src/lib/reviews.ts`: `OwnReview`, `ReviewStatus`, `UpdateReviewResponse`; eligibility type includes the own review.
- `src/i18n/dictionaries/en.ts` + `bn.ts`: manage / edit / delete / status copy.

### Reviewer names: first name + full name on hover
- `src/components/reviews/ProductReviews.tsx`: each review shows the reviewer's first name; hovering or focusing it shows the full name in a tooltip (no tooltip when the name is a single word).
- New `src/components/ui/tooltip.tsx` (shadcn-style, `radix-ui` Tooltip, `z-[95]`).
- `src/components/reviews/WriteReviewDialog.tsx`: the name field is prefilled with the full order name instead of "First L.".
- `src/i18n/dictionaries/en.ts` + `bn.ts`: updated `reviews.dialog.nameHint`.

### Simpler review form
- `src/components/reviews/WriteReviewDialog.tsx`: step 1 is now a single "Email or phone number" input (detected by `@`). After verification the buyer's name is filled in from the order (editable), the rating starts at 5 stars, and the title field was removed — the form is name, stars, comment and photos.
- `src/lib/validators/review.ts`: `parseReviewContact()` + single `contact` field; review schema is `name`, `rating`, `comment`.
- `src/lib/reviews.ts`: eligibility response includes `authorName`.
- `src/i18n/dictionaries/en.ts` + `bn.ts`: `contact`, `contactPlaceholder`, `name`, `nameHint`, `contactInvalid`, `nameShort`, `nameLong`; removed the separate email/phone and title keys.

### Verified product reviews on the product page
- `src/app/shop/[slug]/page.tsx`: fetches approved reviews on the server, sets the header rating/count from the real summary, and adds `aggregateRating` + `review` (author, date, body, rating) to the Product JSON-LD (only when there is at least one review).
- New `src/lib/reviews.ts`: types, `fetchProductReviews()` (revalidate 60s, tag `product-reviews:<slug>`), `reviewsJsonLd()`.
- New `src/components/reviews/`: `ProductReviews` (average, 1–5 bars, list with photos, Verified purchase pill, seller reply, "Show more"), `WriteReviewDialog` (step 1 checks the checkout email/phone with the API; step 2 unlocks stars, title, comment and up to 4 photos with type/size pre-checks; "always resized on the server"), `ReviewStars` (fractional stars).
- New `src/lib/validators/review.ts`: Zod schemas built from the active dictionary so errors show in English or Bangla.
- `src/components/shop/ProductPageContent.tsx`: placeholder reviews replaced by `ProductReviews`; header stars show fractions and link to the reviews section.
- New shadcn primitives `src/components/ui/form.tsx`, `label.tsx`, `dialog.tsx` and `src/lib/utils.ts` (`cn`); added `react-hook-form`, `@hookform/resolvers`, `radix-ui`, `clsx`, `tailwind-merge`.
- `src/app/api/backend/[...path]/route.ts`: forwards `X-Forwarded-For` so the API's per-IP rate limits see the shopper, not the Next server.
- `src/i18n/dictionaries/en.ts` + `bn.ts`: new `reviews` section.

### English / Bangla language switch
- New `src/i18n/`: `config.ts` (locales `en` | `bn`, `NEXT_LOCALE` cookie, `format()` for `{placeholders}`), `dictionaries/en.ts` + `bn.ts` (typed so Bangla must have every English key), `server.ts` (`getLocale()` / `getDictionary()` read the cookie).
- New `src/components/providers/LocaleProvider.tsx`: `useI18n()` → `{ locale, t, setLocale, pending }`. `setLocale` writes the cookie and calls `router.refresh()`; URLs do not change.
- `src/app/layout.tsx`: reads the locale cookie, sets `<html lang>`, Open Graph locale (`en_BD` / `bn_BD`), wraps the app in `LocaleProvider`; adds the Hind Siliguri font (`--font-bengali`) because Poppins has no Bengali glyphs. The root layout now reads a cookie, so pages render per request (fetch caching with `revalidate` is unchanged).
- `src/app/globals.css`: `--font-sans` falls back to `--font-bengali`; `body` no longer forces `poppins.className`.
- `src/components/home/TopBar.tsx`: removed the "Deliver to" country block, the hard-coded calendar date and the BDT currency selector (the site only targets Bangladesh). Email/phone moved to the left; the static "Eng" label is now a working EN / বাং switch.
- Translated UI strings in `Header.tsx` (fallback nav, cart/wishlist labels, mobile drawer), `AccountMenu.tsx`, `HeaderSearch.tsx`, `CategoryBrowseMenu.tsx`, `Footer.tsx` (headings, fallback links, copyright). Nav/footer links configured in the dashboard keep their admin-entered labels.

### Docs
- Added a project section to `AGENTS.md` (below the Next.js auto block) and this `CHANGELOG.md`.
- `Dockerfile`: copies `backend-api/package.json` after the backend folder rename.

### Cart
- `src/lib/guestCartCookie.ts`: guest cart stored in an encrypted cookie.
- `src/lib/cart.ts`, `src/lib/cartTypes.ts`, `src/store/cartSlice.ts`: logged-in users use the DB cart; guest cart merges on login (same product → quantity increased).
- `src/app/cart/page.tsx`, `src/components/cart/CartPageContent.tsx`, `ShippingSummaryValue.tsx`: redesigned cart page with item selection.
- `src/app/checkout/page.tsx`: checks out only the selected items; items can be removed there.

## Earlier

- `src/app/shop/page.tsx`: products-per-page picker, default comes from the dashboard shop setting.
- Store cards use `object-contain` so logos are not cropped; stale image cache fix.
- `src/components/auth/*` (`AuthShell`, `AuthTabs`, `authMotion.ts`, `LoginForm`, `SignUpForm`): animated login/register switch with smoother height animation.

# dashboard — Changelog

Every change made to this app is recorded here, newest first.
Format: date heading, then one bullet per change with the files touched.

## 2026-12-06

### Support inbox: super admin watches every tier

- `src/pages/support/SupportInboxPage.tsx`: for the super admin the list covers all tiers, with a Tier filter and updated header / stat hints ("needs attention" = tier 3). `src/pages/support/SupportInboxTicketPage.tsx`: on a lower tier's ticket the composer and controls are replaced by a "You are watching this conversation" panel with a **Reply as super admin** button; status, priority and assignment unlock after he steps in. `src/lib/support.ts`: `all_tiers`, `own_tier`, `stepping_in`. `AGENTS.md` updated.

### Chats: deleted chats for admins only, vendors can delete, admin backup

- `src/pages/chats/StoreChatsPage.tsx`: **Delete chat** (confirm popup) on a store owner's website-support conversation; when a shopper deletes a chat the store team's open thread closes with a toast, and admins keep the closed view (reworded banner). **Retention & backup** button now also for admins.
- `src/components/chats/ChatDataDialog.tsx`: admins see a read-only Chat backup (download with email, phone and role); only the super admin sees the auto-delete setting (now counted from the day a chat is deleted) and "Remove N deleted chats now". `AGENTS.md` updated.

### Chats: "Chat closed" when the shopper deletes them

- `src/pages/chats/StoreChatsPage.tsx`: a chat the shopper deleted shows a **Closed** pill in the list, a "Chat closed" banner in the thread (with the date) and no composer — history stays visible. Updates live on the new `closed` socket event; a 409 on send refreshes the state. `src/lib/storeChat.ts`: `StoreChat.closed` / `closed_at`, `ChatEvent` `closed`. `AGENTS.md` updated.

### Platform messages labelled with the brand name

- `src/pages/chats/StoreChatsPage.tsx`, `src/components/chats/DirectMessageDialog.tsx`, `src/components/stores/StoreCard.tsx`: the badge, thread title, list label, banner, dialog text and toast say "Niyenin support" instead of "Website support".

### Chats: "Website support" messages and direct messages

- `src/pages/chats/StoreChatsPage.tsx`: messages from website support get an indigo bubble and a **Website support** badge (store owners see them as incoming; staff as their own). Super admin / admin get a **New message** button. Store owners also see their website-support chats in the list (shopper side, `as=customer`, `viewAs`) and can reply. Typing indicator and banner text updated.
- `src/components/chats/DirectMessageDialog.tsx` (new): shadcn Form + Zod dialog — search a shopper / store owner (or use a person chosen elsewhere), write the message, send as website support, then open the conversation. `src/lib/validators/storeChat.ts`: `directMessageSchema`; `src/lib/storeChat.ts`: `ChatMessage.staff`, `DirectTarget`, `StoreChat.viewAs`.
- `src/pages/access/UsersPage.tsx`: **Message** button on active shopper / store-owner cards (super admin / admin). `src/pages/stores/StoresPage.tsx` + `components/stores/StoreCard.tsx`: **Message** button to write to a store's owner.

### Customer chats: product cards in the thread

- `src/pages/chats/StoreChatsPage.tsx`: messages with a product show a card (photo, name, ৳ price, Open product link to the storefront) instead of link text. `src/lib/storeChat.ts`: `ChatMessageProduct`, `ChatMessage.product`.

### Customer chats: retention & backup (super admin)

- `src/components/chats/ChatDataDialog.tsx` (new) + `src/pages/chats/StoreChatsPage.tsx`: super admin gets a **Retention & backup** button. A shadcn `Form` picks automatic deletion (off / 1 / 2 / 3 / 6 months, confirm popup before turning it on), shows how many chats are due and can delete them now (confirm), and downloads a JSON (training) or CSV (spreadsheet) backup of every chat with shopper name, email and phone (confirm popup).
- `src/lib/validators/storeChat.ts`: `chatRetentionFormSchema`, `CHAT_RETENTION_CHOICES`.

### Customer chats: avatars, product card and links

- `src/pages/chats/StoreChatsPage.tsx`: the shopper avatar now shows the built-in avatar (`avatar_preset`) when no photo was uploaded, instead of initials. The "Asking about" bar is a product card (thumbnail, name, **Open product** link to the storefront page). Message text turns http(s) links clickable (`MessageText`, opens in a new tab with `noopener noreferrer`).
- `src/lib/storeChat.ts`: `customer.avatar_preset`, `STOREFRONT_URL`, `productPageUrl(slug)`.

### Customer chats: super admin / admin inbox, load-loop fix, WebSocket proxy

- `src/pages/chats/StoreChatsPage.tsx`: **fixed "Could not load this conversation"** — the page passed a fresh `onRead` every render, which re-created `load` and re-ran the load effect in a loop (request storm, then rate limit). `onRead` is now stable (`useStableCallback`). Super admin / admin see store / product names in the list, an "overview" banner in the thread, and a clearer sender label.
- `src/lib/rbac.ts`: `STORE_CHAT_ROLES` now includes `super_admin` and `admin` (route, sidebar link, unread badge, socket).
- `src/lib/storeChat.ts`: `StoreChat.oversight`; `chatSocketUrl` no longer builds a relative URL — it uses `VITE_WS_URL`, else this origin.
- `vite.config.ts`: proxies `/ws` (`ws: true`) to the API for dev / preview; on Vercel sets `VITE_WS_URL` to the API host (set it explicitly if the API lives elsewhere). Before, the socket never connected locally and the page stayed on "Connecting…".

### Side promo: search a product to fill the link, headline and image

- `src/components/settings/HeroBannerSettingsPanel.tsx`: the side card "CTA link" now uses `PromoProductLinkField` (product search). Picking a product fills the link and headline in the form, then (after a confirm, because the current image is replaced and deleted) calls the new `from-product` endpoint so the product photo becomes the side product image, fitted to the card size. The side product image row shows a tip, and after a pick a notice saying what was filled and at what size. `HeroImageSlot` got an optional `notice`.
- `src/components/settings/home/PromoProductLinkField.tsx`: the picked-product payload now includes the product `id`.

### Hero slider editor: one motion section, animation times, cursor styles + sizes

- `src/components/settings/HeroSliderEditor.tsx`: "Slider settings" and "Slide motion" merged into **Slider & motion** (autoplay; Image animation + time; Text animation + time; "Reset animations to default" with a confirm). The slide-to-slide Animation / Animation speed fields are gone. **Mouse cursor** card: pick one of 4 built-in SVG styles (previewed) or "Upload my own", plus Small / Medium / Big size for the built-in ones; the upload + click point only appear for "Upload my own". Older content with an uploaded icon opens as "Upload my own".
- `src/lib/validators/homeBlocks.ts`: removed the transition constants; added `image_animation_ms` / `text_animation_ms`, `cursor_style`, `cursor_size`, their option lists and `HERO_MOTION_DEFAULTS`.

### Hero slider: image + text animation pickers and cursor icon upload

- `src/lib/validators/homeBlocks.ts`: `HERO_SLIDER_IMAGE_ANIMATIONS` / `_TEXT_ANIMATIONS` / `_CURSOR_HOTSPOTS` with option lists, and `image_animation`, `text_animation`, `cursor_image`, `cursor_hotspot` in `heroSliderFormSchema`.
- `src/components/settings/HeroSliderEditor.tsx`: new "Slide motion" card (Image animation ×4, Text animation ×3) and "Mouse cursor" card (upload via `HomeImageField`, click-point select, "Use the default triangle" with a confirm). Older content loads with defaults.
- `src/lib/imagePresets.ts`: `heroCursor` (48 × 48, PNG) for `hero_slider.cursor_image`, mirroring the API.

### Home content: Save stayed disabled / edits vanished; compact side promo images

- **Bug:** `HomeContentPage` and `HomeSettingsPage` pass new `showError` / `showSuccess` closures every render. The editors listed them as effect dependencies, so any toast (a slider save, an image upload) re-ran the load effect, which refetched and `form.reset()` the side promo form. Unsaved edits were wiped and Save went back to disabled.
- `src/hooks/use-stable-callback.ts` (new): `useStableCallback(fn)` returns a fixed-identity wrapper that calls the latest `fn`.
- `components/settings/home/blockApi.ts` (`useBlockFormLifecycle`), `HeroBannerSettingsPanel.tsx`, `WelcomeModalSettingsPanel.tsx`, `HomeBlocksSettingsPanel.tsx`: wrap `onError` / `onSuccess` with it, so each editor loads once.
- `components/settings/HeroBannerSettingsPanel.tsx`: the two huge side-promo image cards are now compact rows (96×80 thumbnail, label, size badge, Custom/Default tag, size/resize hint, Change/Replace button). Copy tightened.
### Hero slider: pick the animation
- `src/components/settings/HeroSliderEditor.tsx`: new **Animation** select (Slide, Fade, Zoom, Slide up / down, each with a one-line description), **Animation speed (ms)** (300–1500) and the existing autoplay field, inside the shadcn Form. The hint explains that autoplay stops while the mouse is over the slider.
- `src/lib/validators/homeBlocks.ts`: `HERO_SLIDER_TRANSITIONS`, `HERO_SLIDER_TRANSITION_OPTIONS`, `transition` / `transition_ms` in `heroSliderFormSchema`. Content saved before this change loads with `slide` / 700.

### Hero slider editor (add / remove / reorder slides)
- `src/components/settings/HeroSliderEditor.tsx` (new): shadcn Form + react-hook-form + `zodResolver` editor for up to 8 hero slides. Per slide: product image and background image (size badge + dimension check + "always resized on the server" note, via `HomeImageField`), eyebrow, headline, subtext, discount %, price in Taka, button text, product alt text, and product link with the catalog search picker (fills link, price, alt, image). Move up / down, remove (with confirm), add slide, autoplay ms, reset (with confirm).
- `src/components/settings/home/blockApi.ts` (new): `loadBlock` / `saveBlock` / `resetBlock` / `useBlockFormLifecycle` moved out of `HomeComponentsEditor.tsx` so editors can share them.
- `src/components/settings/HeroBannerSettingsPanel.tsx`: now shows the slider editor, then the side promo card only. The main-banner fields are gone (the slider replaces them). Available to admin and super admin in Content → Home content, and to super admin in Settings → Home.
- `src/lib/validators/homeBlocks.ts`: `heroSlideSchema` / `heroSliderFormSchema`. `src/lib/validators/homeHero.ts`: side-only schema. `src/lib/imagePresets.ts`: `hero_slider.*` presets.

### Hero price label and promo slide price must be in Taka
- `src/lib/validators/homeBlocks.ts`: added `isForeignCurrency` / `TAKA_ONLY_MESSAGE`; promo slide `price` rejects `$ € £ ¥`, `USD`, `dollar`.
- `src/lib/validators/homeHero.ts`: `main_price_label` uses the same check (shown by `FormMessage`).
- `src/components/settings/HeroBannerSettingsPanel.tsx`: price label placeholder is now `৳18,099` (was `$ 180.99`).

### Settings → Shop: choose how prices are written
- New **Price format** section in `src/pages/system/settings/storefront/ShopSettingsPage.tsx`: super admin picks one of four looks (`BDT 82,990`, `Tk 10,800`, `24,999৳`, `৳24,999`) for **product cards** and separately for the **single product page**, with live tiles (`src/components/settings/PriceFormatPicker.tsx`).
- `src/lib/priceFormats.ts` (ids, `formatPriceAs`), `src/lib/validators/siteSettings.ts` (`shop_card_price_format`, `shop_page_price_format`), `settingsContext.ts` defaults. The Product card theme previews now show prices in the chosen card format.

### Price format picker: same amount on every tile
- `src/lib/priceFormats.ts`: replaced per-option `sample` values with one shared `PREVIEW_AMOUNT = 25999`, so each tile shows the same number and only the format changes.
- `src/components/settings/PriceFormatPicker.tsx`: uses `PREVIEW_AMOUNT` for the sale price and the +15% struck-through price.

### Security audit: real logout, gateway hardening, vendor order view
- `src/lib/api.ts` `signOutStaff()` + `src/components/dashboard/nav-user.tsx`: **Log out** now calls `POST /api/dashboard/auth/logout` (revokes the server session) before clearing local tokens (DB-02).
- `api/gateway.js`: forwards the staff IP (`X-Real-Client-Ip` + `X-Client-Ip-Secret`, only when `PROXY_IP_SECRET` is set on the dashboard host) and `User-Agent`, so login limits and the sessions list see the real person instead of Vercel; rejects `.` / `..` / `\` in proxied paths.
- `src/lib/validators/category.ts`, `src/lib/validators/safeInput.ts`: bounded the `select … from` and `preg_replace /e` safe-input regexes (no catastrophic backtracking on long text).
- `src/lib/orders.ts`: `OrderAddress.phone` may be `null` — vendors no longer receive customer phone / street address on orders.

### Customer chats: moderators answer chats without a product

- `lib/rbac.ts`: `STORE_CHAT_ROLES` now includes `moderator` (sidebar link, route, unread badge, online presence for the support team).
- `pages/chats/StoreChatsPage.tsx`: role-aware copy, an “Asking about <product>” bar when the customer picked a product, “Support team” sender label on moderator chats; `lib/storeChat.ts` gets `kind` / `product`.

### Super admin: create verified users and verify without OTP

- `components/users/CreateUserDialog.tsx` (new, shadcn Form + zodResolver) and a **Create user** button on `pages/access/UsersPage.tsx`: new account has email/phone verified straight away.
- `components/users/VerifyUserDialog.tsx` (new) and a **Verification** section on `pages/access/UserEditPage.tsx` (sections renumbered 01–05): shows email/phone verified status and “Verify without OTP”.
- `components/users/ReauthField.tsx` (new): asks for the authenticator code when the super admin's 2FA is on, otherwise their login password (`GET /api/dashboard/users/reauth-method`).
- `lib/validators/userAdmin.ts` (new) Zod schemas; `lib/users.ts` `ManagedUser` gains `email_verified_at` / `phone_verified_at`.

### Vendor support: moderator-first chain + order number only on request

- `components/support/NewSupportDialog.tsx` + `lib/validators/support.ts`: the order number field is hidden by default and only appears (and is required) after the vendor turns on "Link an order"; chats and tickets without it never ask for one. Added a short note that a moderator answers first, then an admin if the moderator escalates, then the super admin if the admin escalates. The vendor's store is attached automatically by the API.
- Inbox: `pages/support/SupportInboxPage.tsx` tier hint ("Takes every new request" / "Only tickets a moderator escalates" / "Only tickets an admin escalates"); `SupportInboxTicketPage.tsx` buttons read "Escalate to admin" / "Escalate to super admin" with matching dialog text; `lib/support.ts` tier 3 label is now "Super admin".

### Footer settings: add / edit / remove social links

- `components/settings/SocialLinksEditor.tsx` replaces `SocialOrderEditor`: per-network URL field (shadcn Form + Zod via `lib/validators/socialLinks.ts`), "Add a social link" buttons for networks not shown, remove with a confirm modal (clears the link so the icon disappears from the storefront), drag & up/down reorder. Reorder / remove save instantly; URL edits use "Save links". A listed row with an empty URL is rejected on save.
- `components/settings/HeaderSettingsPanel.tsx`: social URL fields removed (now only in Footer settings); no longer sends `social_*`.

### Footer settings: drag & drop order for social icons

- `components/settings/SocialOrderEditor.tsx` (new, shown in Footer settings, super admin): drag handle + up/down buttons, saved instantly with `PATCH /api/dashboard/site-settings/chrome { social_order }`, reverts on error. Shows each network's URL (or "hidden — no URL"). Icons copied to `public/social/`.
- `lib/validators/siteSettings.ts`: `social_order` on the settings type.

### Customer chats inbox for stores (live over WebSocket)

- `pages/chats/StoreChatsPage.tsx` (route `/chats`, `STORE_CHAT_ROLES` = vendor in `lib/rbac.ts`): conversation list + thread with live messages, typing, unread; reply uses shadcn Form + Zod (`lib/validators/storeChat.ts`). Falls back to polling when sockets are blocked.
- `hooks/use-store-chat-socket.ts`: store-side socket (ticket from `/api/chat/ws-ticket`); while it is open — or the `POST /api/chat/heartbeat` fallback runs — shoppers see the store as Online. `lib/storeChat.ts`: types + helpers.
- `components/dashboard/app-sidebar.tsx`: "Customer chats" link under Support with unread badge; keeps the store online while the dashboard is open. `App.tsx`: route.

### Backups: delete with confirmation

- `pages/system/settings/audit/BackupSettingsPage.tsx`: each archive card has a red **Delete** button. It opens the shared `useConfirm` popup (title names the stamp, says the ZIPs + manifest are removed and it cannot be undone; **Delete backup** / **Cancel**). While the request runs the button shows a spinner; on success the card disappears and a toast confirms, errors show as a toast. Calls the new `DELETE /api/dashboard/backups/:stamp`.

### Stores page: compact cards + list view

- `components/stores/StoreCard.tsx` (new): grid tile (slim 64 px banner, overlapping logo, name + slug, colour-coded status pill, Owner / Page style, Edit + Design buttons) and a one-line list row with fixed columns. Status colours: active green, pending amber, suspended orange, banned red, inactive grey.
- `pages/stores/StoresPage.tsx`: uses `StoreCard`; Grid / List toggle in the catalog header (remembered in `localStorage` as `niyenin.stores.view`); grid is 1 / 2 / 3 / 4 columns. The old 16:9 banner cards (about 350 px tall) are gone.

### Product card theme picker: cleaner layout

- `components/settings/ProductCardThemePicker.tsx`: previews are now realistic-size cards (max 13.5 rem, 12 px title, 13 px price) centred on a muted stage instead of stretching to the full tile width; responsive auto-fill grid (15 rem min); one clear selected state (ring, check badge, “Selected” tag) replacing the duplicate pill + radio; neutral gradient image well and a real shadow on the Elevated preview.

### Product card theme preview: corner ribbon

- `components/settings/ProductCardThemePicker.tsx`, `lib/productCardThemes.ts`: Classic preview now shows the diagonal NEW corner ribbon used by the storefront.

### Settings → Shop: product card theme picker

- `lib/productCardThemes.ts` (new): the 5 theme ids + names / descriptions (mirrors `frontend/src/lib/productCardThemes.ts` and the API enum).
- `components/settings/ProductCardThemePicker.tsx` (new): radio grid with a live mini preview of each card (NEW badge, rating, price with struck-through offer price + `-x%`, Add to Cart / Buy Now) and a “Selected” marker.
- `pages/system/settings/storefront/ShopSettingsPage.tsx`: new “Product card theme” section inside the same shadcn Form (saves with the single Save settings button).
- `lib/validators/siteSettings.ts`, `pages/system/settings/settingsContext.ts`: `shop_card_theme` field (Zod enum, default `classic`).

### Support: vendor help center + staff inbox + channel settings

- `pages/support/`: `SupportTicketsPage` (vendor: pick live chat / ticket / email / phone-WhatsApp, follow conversations), `SupportTicketPage` (thread, close with confirm), `SupportInboxPage` (staff queue: filters, search, summary, 15 s refresh), `SupportInboxTicketPage` (thread, internal notes, status / priority / assign, escalate dialog), `SupportSettingsPage` (shadcn Form: enable channels, contact details, hours; super_admin + admin).
- `components/support/`: badges, message list + composer (Ctrl+Enter, internal-note switch), `NewSupportDialog` (shadcn Form + Zod), `SupportChannelPicker`, ticket list rows.
- `hooks/use-support-thread.ts`: loads a thread and polls `?after=<lastId>` (4 s live chat, 20 s ticket, paused when the tab is hidden).
- `lib/support.ts`, `lib/validators/support.ts`, `lib/rbac.ts` (`SUPPORT_REQUEST_ROLES`, `SUPPORT_INBOX_ROLES`, `SUPPORT_SETTINGS_ROLES`), `App.tsx` routes, `app-sidebar.tsx` (Support links + unread badge).
- `AGENTS.md`: support conventions.

## 2026-12-03

### Stay logged in ~365 days (staff + vendor)

- `lib/secureStorage.ts`: sealed auth keys move to `localStorage` (with one-time migrate from `sessionStorage`) so refresh tokens survive browser restarts.
- `AuthSessionGuard.tsx`: removed 1h elevated-role idle logout; session length follows API refresh JWT (~365d).
- `store/auth.ts`, `pages/auth/LoginPage.tsx`, `AGENTS.md`: comments / expired-session copy updated.

## 2026-11-21

### Login reCAPTCHA blocked in production

- `vercel.json` and `nginx.conf`: Content-Security-Policy now allows Google reCAPTCHA scripts (`script-src`) and the checkbox iframe (`frame-src`). Production was `script-src 'self'` with no `frame-src`, so the widget never loaded. Vite dev sends no CSP, which is why it worked locally.

## 2026-11-18

### Vercel `npm ci` lockfile sync

- Regenerated `package-lock.json` so `qrcode.react@4.2.0` is included (fixes Vercel `Missing: qrcode.react@4.2.0 from lock file`).
- `package.json` `allowScripts.esbuild` for npm 11+ on Vercel.

### Deploy docs (API cPanel env)

- Root `DEPLOY.md` Spaceship API env notes: empty `REDIS_URL`, shared app keys / `PROXY_IP_SECRET` with the API (dashboard uses `API_PUBLIC_KEY` + `API_SECRET_KEY`).

### Deals of the Day editor + ratios

- `DealsOfDayEditor`: edit left promo, countdown, autoplay, and center/right slide arrays with confirm-on-remove; image uploads via `HomeImageField`.
- Presets: center main/thumb **4:3**, right main/thumb **10:9**, left product transparent **13:12** — wrong ratio shows field error before upload.

### Promo slider upload ratio

- `homePromoSlide` preset is **1000×750 (4:3)**; `homePromoBg` is **1920×870 (~11:5)** so dashboard uploads match the storefront strip (was wrongly 760×540 / 1920×500).

### Seller KYC thumb effect

- `SellerKycDocThumb`: no synchronous `setState` in the effect; loading is derived when `forUrl` ≠ current `fileUrl`.

### Dynamic promo slider + Home content for admin

- **Content → Home content** (`HOME_CONTENT_ROLES`): admin + super_admin edit hero, welcome modal, promo slider without full Site settings.
- Promo slider editor: add/remove slides (confirm), per-slide image upload, product search → `/shop/{slug}` CTA; storefront href Zod validation.

## 2026-11-17

### Seller applications queue + KYC settings

- Support → **Seller applications** (`/support/seller-applications`): admin/super_admin review with staff authenticity checklist, approve/reject confirm.
- Settings → Integrations → **KYC**: staff vs paid API mode (Porichoy stub), encrypted API key reveal.
- `SELLER_APPLICATION_ROLES` in `rbac.ts`; sidebar + settings tabs wired.
- KYC previews use Bearer `apiDownload` blobs (`SellerKycDocThumb`); public `/uploads/seller-kyc` is blocked.
- Approve review sends `staff_checklist_confirmed: true` (API-enforced with the UI checklist).

### Local Docker mail + SMS catcher (workspace)

- Root `docker-compose.db.yml` / `pnpm docker:db` (+ `docker:dev`): Mailpit + SMS catcher for dashboard email/SMS test sends while apps run via `pnpm dev`. See root README.

### CSRF + Google reCAPTCHA on staff login + settings

- Settings → Integrations → **reCAPTCHA** (`RecaptchaSettingsPage` / `RecaptchaSettingsPanel`): enable, v2/v3 (default v2), site/secret keys (encrypted reveal), v3 min score.
- `LoginPage`: fetches CSRF + captcha-config; sends `X-CSRF-Token` / `csrfToken` / `captchaToken`; v2 widget or v3 execute on password submit.
- `lib/csrf.ts`, `lib/recaptcha.ts`, `apiFetch` CSRF header + `credentials: include`; gateway forwards CSRF header/cookie and Set-Cookie.

## 2026-11-15

### Store create/edit — search tags + short description

- `validators/shop.ts` + `StoreCreatePage` / `StoreEditPage`: **Short description** (public blurb) and **Search tags** (comma-separated) — owner name is not published on the storefront.

### Per-store design note + footer All stores hint

- `StoreEditPage`: storefront layout callout — each owner’s theme/accent is separate from global Settings → Storefront; link to Customize store page.
- `ShopSettingsPage` / `FooterSettingsPage`: copy clarifies global shop vs per-store design; footer Find It Fast should include All stores → `/stores`.

### Hide fee plan on super-admin house store

- `StoreEditPage`: Fee plan section hidden when the store owner is super admin (your My store). Fees only apply to partner-owned stores.

### Store edit — logo/banner wait for Save changes

- `StoreEditPage`: picking logo or banner only sets a local preview; upload runs with the form when **Save changes** is clicked (no immediate auto-save).

### Super admin stores — My store vs create-for-owner

- `StoresPage`: for super admin, **My store** section (highlighted) vs **Partner stores**; CTA **Create store for owner**.
- `StoreCreatePage`: distinct owner-first panel — create assigns an owner; copy distinguishes house store (you) vs partner owner.

### Authenticator optional — Profile on/off for admins too

- `ProfilePage` Authenticator card: Enable / Disable for every role (no “Disable locked” for admin).
- Login no longer forces admin 2FA setup; challenge only if already enabled (API policy).
- `AGENTS.md` updated.

### Store fee plan + team UI + order settlements

- `lib/validators/shop.ts` + `lib/shops.ts`: fee plan / rent fields and `members` on shop type.
- `lib/rbac.ts`: `STORE_EDIT_ROLES`, `STORE_TEAM_ROLES`, `STORE_FEE_ROLES` (super_admin fees; moderator+ helpers).
- `StoreEditPage`: Fee plan Form section (super_admin edit; others read-only); Team section via `StoreTeamSection` (search helpers, confirm before remove).
- `components/shops/StoreTeamSection.tsx`: helper-candidates search, add/remove with confirm modal.
- `OrderDetailPanel` + `lib/orders.ts`: show per-store `platform_fee` / `vendor_net` from `settlements[]`.
- `StoresPage` / `App` routes: moderators can open store edit for team management.

### Vendor product edit — not your store

- `ProductCreatePage` / `ProductEditPage`: elevated Store select includes **Niyenin (platform)**; default create is platform (not a partner shop). Helper copy notes vendors only edit their own store.
- `lib/validators/product.ts`: `PRODUCT_PLATFORM_VENDOR_VALUE` + `toProductApiBody` sends `vendor_id: null` for platform.
- `ProductEditPage`: 403 “not in your store” shows a clear “Not your store” empty state instead of a bare error line.
- `ProductsPage`: platform rows (no shop) show **Niyenin** in the placement line.

### Authenticator code auto-submits at 6 digits

- Added `components/auth/TotpCodeInput.tsx` — digits-only, fires `onComplete` when 6 characters are typed/pasted.
- `LoginPage` challenge + setup and Profile enable + regenerate: auto-submit on complete; wrong code shows the API error, clears the field, and refocuses for the next code.
- Submit button still works as a fallback and shows “Checking code…” while verifying.

## 2026-11-14

### 2FA QR dark mode + required-role disable clarity

- `TotpQrCode`: always white pad + black modules so scans work in dark theme (Login + Profile).
- Profile: required roles show locked “Disable” with policy copy; optional roles still disable with password + authenticator/recovery code.

### Settings tab switch — no page jump

- `DashboardLayout`: `/settings/*` shares one `pageEnter` key so Identity → Header does not remount the whole shell.
- `SiteSettingsLayout`: tab changes show a short pulse skeleton, keep `min-h` on the panel, soft `FadeIn`, and scroll the inset to top smoothly.

### Catalog pagination (products, categories, brands)

- Shared `CatalogPagination` (page window, prev/next, 12/24/48 per page) — same pattern as Orders.
- `ProductsPage` / `CategoriesPage` / `BrandsPage` send `page` + `limit` to the API instead of `limit=100`; filters/search reset to page 1.
- Page sizes validated in `lib/validators/catalogView.ts` (`CATALOG_PAGE_SIZES`).

### Catalog list / grid view (products, categories, brands)

- View modes: `grid4` / `grid3` / `grid2` / `list` (storefront-style density icons); legacy `grid` maps to `grid3`.
- Shared `CatalogViewToggle` + `useCatalogViewMode` (localStorage per page) + `catalogItemClassName` for consistent cards/rows.
- `ProductsPage`, `CategoriesPage`, `BrandsPage`: wider 2-col cards, denser 4-col, proper list rows with status + actions.
- Zod in `lib/validators/catalogView.ts` (re-exported from product/category/brand validators).

### Page change motion ≠ login FadeUp

- `lib/motion.ts` `pageEnter`: short fade + slight horizontal slide (route nav only), not the login upward rise.
- `page-shell` + settings chrome use `FadeIn` so nested sections do not re-run login-style `FadeUp` on every navigate; `LoginPage` still uses `FadeUp`.

### Staff authenticator 2FA (TOTP)

- `LoginPage.tsx`: after password, setup wizard (QR + manual key + confirm) or 6-digit / recovery challenge; shows one-time recovery codes after enroll-from-login.
- `ProfilePage.tsx`: Authenticator security card — status, enable, regenerate recovery, disable (confirm modal; blocked for required roles).
- `lib/validators/twoFactor.ts`, `qrcode.react`, `StaffUser.two_factor_*` flags in `lib/api.ts`. Noted in `AGENTS.md`.

### World map pins + hidden sidebar scrollbar

- `WorldMap.tsx`: glowing pins on each country with traffic (BD / IN / CA stay visible when small); stronger fills; hover shows ISO code.
- Overview “Top countries” list: staggered cards, ISO badges, animated bars; clearer copy for mapped vs local visits.
- Sidebar: `scrollbar-none` + smooth scroll (scrollable, bar hidden); global utility in `index.css`; slightly stronger `pageEnter` motion.

### Professional shadcn dashboard redesign (brand kept)

- **Shell:** `DashboardLayout` soft content frame; `app-sidebar` grouped Workspace / Marketing / Content / Support / System (Site settings link); sticky `site-header` path breadcrumbs; `page-shell` adds `PageToolbar` / `PagePanel` and header border polish.
- **Settings:** sticky desktop left nav + mobile chips; `SettingsSection` / new `SettingsCard` with FadeUp; tab content fades on route change.
- **Marketing:** SEO page uses `SegmentedControl` for page keys + staggered live preview column.
- **Content:** FAQ / Terms / Privacy full-width editors; staggered status aside; category cards use brand-tint header strip.
- **Lists:** Overview KPI stagger; Orders/Reviews toolbar strip; Categories card hover; Notifications header matches PageHeader rhythm.
- Motion stays LazyMotion `domAnimation` only (`FadeUp` / `Stagger` / `pageEnter`).

### Settings menu grouped + Backups cards like Social login

- `settingsTabs.ts`: `SETTINGS_TAB_GROUPS` — Storefront / Integrations / Tracking / System.
- `SiteSettingsLayout.tsx`: nav shows labeled group cards instead of one long pill wrap.
- `BackupSettingsPage.tsx`: schedule + archive rows use the same icon/badge/card pattern as Google/Facebook social login.

### Backups UI: monthly cron + super-admin notify copy

- `BackupSettingsPage.tsx`: describes once-a-month schedule and cron-only super-admin notifications; Run backup now button unchanged.
- `NotificationsPage.tsx`: `backup.*` types labeled “Backup”.

### Super-admin Backups settings tab

- `pages/system/settings/audit/BackupSettingsPage.tsx`: list dated backups, run now, download uploads ZIP and database SQL ZIP (`apiDownload`); only reachable under system settings (super_admin).
- Wired in `settingsTabs.ts`, `settings/index.ts`, and `App.tsx` at `/settings/backups`. Noted in `AGENTS.md`.

## 2026-11-13

### Local `.env.dev` for `pnpm dev`

- Added gitignored `.env.dev` with localhost Vite URLs and empty app keys (matches backend when keys are not enforced).

## 2026-11-10

### Elevated staff idle logout (1 hour)

- `AuthSessionGuard.tsx`: `super_admin` / `admin` / `moderator` are signed out after 1h with no pointer/keyboard activity (`forceLogout("idle_timeout")`), matching the API’s 1h staff refresh window. Vendors are unchanged.
- `LoginPage.tsx`: message for `?reason=idle_timeout`.

## 2026-11-09

### Nav editor hint for category URLs

- `SiteNavMenuEditor.tsx`: path placeholder shows `/shop?category=laptops` so editors stop saving bare `/automotive`-style links that 404 on the storefront.

## 2026-11-08

### Seal staff sessionStorage (tokens + user)

- `lib/secureStorage.ts`: seal sessionStorage values so DevTools does not show plain JWTs / user JSON.
- `lib/authKeys.ts` + `store/auth.ts` + `lib/api.ts`: read/write access, refresh, and user via sealed helpers; short-lived `rm_access` cookie unchanged for the API proxy.

### Google OAuth origin_mismatch hint

- `SocialLoginSettingsPanel.tsx`: Social login docs spell out Authorized JavaScript origins for www / apex / localhost (fixes production Error 400: origin_mismatch).
- Root `DEPLOY.md`: same Console checklist for storefront Google Sign-In.

## 2026-11-07

### Privacy policy content editor

- `pages/content/PrivacyPageEditor.tsx`: edit `/privacy-policy` like Terms (sections, effective date, SEO).
- Sidebar + routes + `CONTENT_PAGE_META.privacy` → `/api/dashboard/pages/privacy`.

### Geist Sans replaces Inter CDN

- `index.html`: removed Google Fonts Inter links.
- `src/index.css`: self-hosted **Geist Sans** via `@fontsource/geist-sans` (400–700); `--font-sans` and body use `"Geist Sans"`.
- `vercel.json` CSP: dropped `fonts.googleapis.com` / `fonts.gstatic.com` (fonts are same-origin now).
- `AGENTS.md` + `.cursor/skills/dashboard-design`: typography docs say Geist Sans.
- Dependency: `@fontsource/geist-sans`.

## 2026-11-03

### Vercel install uses npm (dashboard is Root Directory)

- Why it failed: `vercel` from `dashboard/` only uploads that folder (244 files). `cd .. && pnpm …` had no `pnpm-lock.yaml`, and global `pnpm@12` install scripts were blocked on Vercel.
- `package-lock.json` (new): lockfile for Vercel `npm ci`.
- `vercel.json`: `npm ci` + `npm run build`.
- `package.json`: removed `packageManager` pnpm pin so Vercel does not try pnpm 12.
- `DEPLOY.md` / `AGENTS.md`: document npm-on-Vercel vs pnpm-locally.

### Shop settings Select TypeScript casts

- `src/pages/system/settings/storefront/ShopSettingsPage.tsx`: Radix `onValueChange` is typed as `string`; cast to `shop_default_view` / `shop_pagination_mode` unions before `setValue`.
- `src/lib/validators/siteSettings.ts`: shop count fields use `z.number()` again — `z.coerce.number()` made zodResolver input/output diverge and broke `tsc` on `SiteSettingsLayout`.

### Professional list headers + Inter

- Font switched from Poppins to **Inter** (`index.html`, `src/index.css`).
- `src/components/dashboard/page-shell.tsx`: added flat `PageHeader` + `SegmentedControl` for list/analytics pages; green `PageHero` stays for create/edit.
- Overview, Orders, Users, Stores, Products now use `PageHeader` (simple title + subtitle + actions, matching Overview chrome).
- Project skill: `.cursor/skills/dashboard-design/SKILL.md`; `AGENTS.md` + `.cursor/rules/dashboard-redesign-motion.mdc` updated.

### Theme toggle in top navbar; shop settings Save stays active

- `src/components/dashboard/theme-toggle.tsx` (new) + `site-header.tsx`: light/dark switch lives in the top navbar next to notifications.
- `src/components/dashboard/nav-user.tsx`: removed the user-menu **Appearance** submenu (Profile / Site settings / Log out stay).
- `src/pages/system/settings/GeneralSettingsForm.tsx`: subscribe with `useFormState({ control })` so Save enables after edits (the form lives in `SiteSettingsLayout`, so plain `form.formState.isDirty` never re-rendered this child). Reset after a successful PATCH; surface the first validation error when submit is blocked.
- `src/pages/system/settings/storefront/ShopSettingsPage.tsx` + `src/lib/validators/siteSettings.ts`: Select changes use `setValue(..., { shouldDirty: true })`; Infinite → Numbered pages clamps **Products per page**; shop counts use `z.coerce.number()`.

### pnpm 12 workspace settings + dependency bumps

- Root `pnpm-workspace.yaml`: moved `overrides` / `allowBuilds` out of ignored `package.json#pnpm`; removed nested `frontend/pnpm-workspace.yaml` + stale nested lockfiles.
- `package.json`: React 19.3.1, TipTap 3.32, lucide/radix/zod/zustand/hook-form patches; `eslint@10.14.0`; `packageManager` → `pnpm@12.15.0`.

## 2026-11-02

### Local MySQL-only Docker Compose

- Root `docker-compose.db.yml`, `package.json` `docker:db`, and `README.md`: DB + phpMyAdmin only with volume `retail_market_mysql_data` for WSL local-dev.

## 2026-10-30

### Deploy docs note Redis for API rate limits

- Root `DEPLOY.md`: optional `REDIS_URL` on the API for shared rate limits / public GET cache (empty on Spaceship).

### Product edit survives a brands list failure

- `src/pages/catalog/products/ProductEditPage.tsx`: the product loads first. Categories, brands, and shops load next; if brands returns 500 the form still opens and shows a warning instead of blocking the page.
- `src/lib/validators/product.ts`: empty brand is sent as `null`.
- `api/gateway.js`: default upstream is `https://api.niyenin.com`, and upstream failures return 502 with a clear message. Set `API_PROXY_TARGET` on Vercel to the same host.

### Dropped legacy API host wpseemol.site

- Root `DEPLOY.md`: dashboard env table uses `API_PROXY_TARGET=https://api.niyenin.com` and niyenin.com app URLs. Removed `https://niyenin-api.wpseemol.site`.

### Production domains on niyenin.com

- `.env.prod`: `VITE_API_URL` / `API_PROXY_TARGET` → `https://api.niyenin.com`, `VITE_APP_URL` → `https://dashboard.niyenin.com`, `VITE_STOREFRONT_URL` → `https://www.niyenin.com`.

## 2026-10-25

### Disabled buttons show a blocked cursor

- `src/components/ui/button.tsx`: a button that can be clicked uses the pointer. A disabled button keeps the not-allowed cursor, including Save changes before anything is edited.

### API connection caption removed

- `src/components/dashboard/site-header.tsx`: the “API connected” badge is gone from the header in production and in local dev. The header no longer polls `/api/health`.
- Removed `src/components/ApiHealthBadge.tsx` and `fetchHealth` from `src/lib/api.ts`.

### Super admin can delete another user

- `src/pages/access/UserEditPage.tsx`: a super admin sees **Delete user** on someone else's account. A confirmation asks before the delete. The signed-in super admin has no delete button on their own account, so the shop cannot be left with zero super admins.

### Save only after an edit

- Edit screens keep **Save changes** off until a field, option, variant, or new product image actually changes. Saving again clears that state.
- Product, brand, category, store, user, profile, password, FAQ, terms, SEO, page design, site settings, and home sections all follow this.
- While the browser is offline the button stays off, the edits remain on the page, and a banner plus a toast say when you are back online and can save.
- `src/store/connection.ts`, `src/hooks/use-edit-save.ts`, `src/hooks/use-baseline-dirty.ts`, `src/components/providers/ConnectionWatcher.tsx`, and the edit pages listed above.

### Product editor TipTap warning

- `src/components/products/RichTextEditor.tsx`: StarterKit already includes link and underline, so those two are not registered a second time. The console warning “Duplicate extension names found” stops.

### Dashboard permission policy

- `vercel.json`: the same permission list as the storefront. `unload` and clipboard stay allowed on this site. Camera, microphone, and location stay blocked.

### Dashboard saves and unload policy

- `vercel.json`: the page allows `unload` again, so Chrome stops reporting “unload is not allowed” while a save is in progress.
- `api/gateway.js`: staff calls keep their bearer token when the `Authorization` header is dropped, and update bodies are still forwarded if the host already parsed them. API responses are not cached.
- `src/lib/api.ts`, `src/lib/authKeys.ts`, `src/store/auth.ts`: the access token is also sent as `X-Staff-Token` and a same-origin `rm_access` cookie.
- `AGENTS.md`: proxy note for that token.

### Dashboard API proxy reached login

- `api/gateway.js`, `vercel.json`: every `/api` path, including `/api/dashboard/auth/login`, is forwarded to the API with the server keys. The old catch-all missed nested paths (404) and crashed while copying the response (500).
- Removed `api/[...path].js`.

### `.env.dev` and `.env.prod`

- `.env.dev`, `.env.prod`: local values and live values are separate. `.env` no longer holds those values.
- `vite.config.ts`: `pnpm dev` reads `.env.dev`. `pnpm build` and `pnpm start` read `.env.prod`.
- `.env.example`, `AGENTS.md`: the two file names.

### API calls go through a server proxy

- `vite.config.ts`: the dev and preview servers forward `/api` to the real API and add `X-Public-Key` and `X-Api-Secret`. Those values are not `VITE_` variables, so they are not in the browser bundle.
- `api/[...path].js`, `vercel.json`: the hosted dashboard does the same. `/api` is not rewritten to `index.html`.
- `src/lib/api.ts`: a missing app key is reported as `API_KEY_REQUIRED` instead of signing the staff user out.
- `.env.example` and `AGENTS.md` document `API_PUBLIC_KEY`, `API_SECRET_KEY`, and `API_PROXY_TARGET`.

### Vercel build and live URLs

- `package-lock.json`: removed. It pointed at this machine’s pnpm store, so Vercel’s `npm install` never installed `typescript` and `tsc` exited 127.
- `pnpm-lock.yaml`, `package.json`: the Vercel install uses pnpm 10.28.0. `vercel.json` runs `pnpm install` and `pnpm run build`.
- `vite.config.ts`: a Vercel build falls back to the live API and niyenin.com app URLs when `VITE_` vars are unset. Local `.env` values still win.
- `.env.example` and `DEPLOY.md` list those hosts.

### Production start script

- `package.json`: `pnpm run start` serves the built app with Vite preview. There was no `start` script, so that command failed.
- Dev, preview, and start listen on **4173**. Port 5173 is inside the Windows reserved range 5141–5240, so `vite preview` exited with `EACCES`.
- `vite.config.ts`, `.env`, `.env.example`, `Dockerfile`: same port. Compose maps the dashboard to 4173. `src/lib/api.ts`: the auth store is imported directly. The dynamic import was also pulled in statically, which Vite warned about during `pnpm run build`.
- `AGENTS.md`: scripts table includes `start` and the new port.

## 2026-10-24

### Vercel deploy and security headers

- `DEPLOY.md` (repo root): this app is hosted on Vercel for now. `vercel.json` serves the SPA and sets HSTS, `nosniff`, frame, referrer, and a content security policy.
- `nginx.conf`: the same headers for a later VPS image. `connect-src` and `img-src` allow `https:` so the API host can change without editing the config.
- `AGENTS.md` points at the deploy guide.

### Products per page only for numbered shop pages

- `src/pages/system/settings/storefront/ShopSettingsPage.tsx`: “Products per page” shows only when pagination is numbered pages. Infinite scroll keeps the other shop options and explains that shoppers do not pick a page size.

### Storefront login image

- `src/lib/imagePresets.ts`: `loginPanel` is 960 × 1200 (4:5).
- `src/lib/validators/siteSettings.ts`: settings include `login_image`, and the file check rejects unsafe uploads.
- `src/pages/system/settings/storefront/IdentitySettingsPage.tsx`: Website identity has a Storefront login image upload. It is resized on the server and shown on the left side of the storefront login page.

### Shop pagination setting

- `src/lib/validators/siteSettings.ts`: `shop_pagination_mode` is `pages` or `infinite`.
- `src/pages/system/settings/settingsContext.ts`: form defaults include the mode so a save keeps the stored value.
- `src/pages/system/settings/storefront/ShopSettingsPage.tsx`: Shop catalog has a Pagination select (numbered pages or infinite scroll).

## 2026-10-23

### Show wholesale orders

- `src/lib/orders.ts`: `OrderRow.kind` is `retail` or `wholesale`.
- `src/pages/orders/OrdersPage.tsx`: wholesale orders show a Wholesale label next to the order number and the customer name.

## 2026-10-22

### Production Docker stack

- `nginx.conf`: gzip, no cache on `index.html`, long cache on hashed `/assets/`, and basic response headers.
- `package.json`: `@types/geojson` and `@types/topojson-specification` are direct dependencies so the production image type-check can see them. `HomeComponentsEditor.tsx`: the unused `onError` argument no longer fails `tsc`.
- Root `docker-compose.prod.yml` and `.env.production.example`: the dashboard image is built with `VITE_API_URL` / `VITE_APP_URL` / `VITE_STOREFRONT_URL` from the public production URLs.

### Top loading bar on reload and page changes

- `src/components/providers/NavigationProgress.tsx`: `react-top-loading-bar` shows a green bar at the top when the dashboard reloads and when the route changes. Mounted in `src/main.tsx`.

## 2026-10-16

### WhatsApp gateway settings

- New Settings tab `/settings/whatsapp` (`WhatsAppGatewaySettingsPage` + `WhatsAppGatewaySettingsPanel`): configure Meta Cloud API or Twilio WhatsApp for phone OTP (encrypted token, reveal with password, test send).
- `src/lib/validators/whatsappGateway.ts`: Zod form schema + API body helpers.
- `settingsTabs.ts` / `App.tsx` / settings barrel: WhatsApp tab next to SMS gateway.

## 2026-10-15

### Optional Bangla version for products

- `src/components/products/ProductBanglaSection.tsx` (new): step 04 "Bangla version" on the product create / edit pages — a switch (off by default) revealing the Bangla name, short description and rich-text description. The slug is shared with English.
- `src/components/dashboard/bangla-version-fields.tsx`: `BanglaVersionFormFields` takes `descriptionLabel`, `extraFields` (also cleared when switched off) and `children` for extra inputs.
- `src/lib/validators/product.ts`: `bn_enabled`, `name_bn`, `short_description_bn`, `description_bn` with safe-input / safe rich-text checks; `toProductApiBody` sends `null` when the switch is off. `PRODUCT_BANGLA_DEFAULTS` + `productBanglaValues()` for form defaults.
- `src/pages/catalog/products/ProductCreatePage.tsx` / `ProductEditPage.tsx`: Bangla section added (variants moved to step 05). Edit opens the switch when Bangla text exists and confirms before removing it.
- `src/lib/products.ts`: Bangla fields on `Product`.

### Optional Bangla version for stores + shared Bangla fields
- New `src/components/dashboard/bangla-version-fields.tsx` with two versions of the "Add Bangla version" switch plus Bangla name and description fields: `BanglaVersionFields` (controlled, for `useState` pages) and `BanglaVersionFormFields` (shadcn `FormField`s, for react-hook-form pages). It replaces `components/categories/CategoryBanglaFields.tsx` and `components/brands/BrandBanglaFields.tsx`, which were deleted, and the category and brand pages now use it.
- `src/pages/stores/StoreCreatePage.tsx`: new step 03 "Bangla version", off by default so it can be skipped. Sends `shop_name_bn` / `description_bn` only when the switch is on.
- `src/pages/stores/StoreEditPage.tsx`: new step 02 "Bangla version". "Storefront layout" is now step 03 and "Change history" step 04. The switch starts on when the store already has Bangla text, and turning it off with text present asks for confirmation (`useConfirm`). The Bangla fields are checked with Zod and safe input before saving.
- `src/lib/validators/shop.ts`: `bn_enabled`, `shop_name_bn`, `description_bn` in the create schema; new `shopBanglaSchema`, `STORE_BANGLA_COPY` and `bnOrNull()`. `src/lib/validators/brand.ts`: new `BRAND_BANGLA_COPY`.
- `src/lib/shops.ts`: `shop_name_bn` / `description_bn` on `Shop`.

### Optional Bangla version for brands
- New `src/components/brands/BrandBanglaFields.tsx`: shadcn `FormField`s (via `useFormContext`) for an "Add Bangla version" switch plus optional Bangla name and description. Turning the switch off clears both fields.
- `src/pages/catalog/brands/BrandCreatePage.tsx`: new step 03 "Bangla version", off by default so it can be skipped.
- `src/pages/catalog/brands/BrandEditPage.tsx`: the same step 03. The switch starts on when the brand already has Bangla text. Turning it off with text present asks for confirmation (`useConfirm`). "Linked store" is now step 04.
- `src/lib/validators/brand.ts`: `bn_enabled`, `name_bn` (≤120), `description_bn` (≤500) with safe input. `toBrandApiBody` sends `null` when the switch is off or a field is blank.
- `src/lib/brands.ts`: `name_bn` / `description_bn` on `Brand`.

### Optional Bangla version for categories
- New `src/components/categories/CategoryBanglaFields.tsx`: an "Add Bangla version" switch that shows optional Bangla name and description fields. The help text explains that the slug is shared and that the English name is used when the Bangla name is empty.
- `src/pages/catalog/categories/CategoryCreatePage.tsx`: new step 03 "Bangla version", off by default so it can be skipped. Sends `name_bn` / `description_bn` only when the switch is on.
- `src/pages/catalog/categories/CategoryEditPage.tsx`: the same step. The switch starts on when the category already has Bangla text. Turning it off with text present asks for confirmation (`useConfirm`), then the text is cleared on save.
- `src/lib/categories.ts`, `src/lib/validators/category.ts`: `name_bn` / `description_bn` types and Zod rules (safe input, ≤150 / ≤5000, blank becomes `null`).

### Readable primary buttons
- `src/components/ui/button.tsx`: the default button variant used white text on the bright brand green (`#00b207`). That contrast is only about 2.9:1, so labels such as "Add product", "Add brand", "Add category" and Save looked faint. The variant now uses the darker brand green (`bg-brand-hover`, `#2c742f`, about 5.8:1 with white), bold text and a soft shadow, with a darker green on hover. There are no `dark:` classes, so pages that pass their own `bg-*` keep working in dark mode. The `--primary` token is unchanged, so focus rings, charts and accents keep the bright green.

### Stores hero "Create store" button
- `src/pages/stores/StoresPage.tsx`: the hero button used `text-brand-deep`, which turns pale green in dark mode, so its text could hardly be seen on the white button. It now uses fixed dark-green text (`#14361c`) in both themes, is taller (`h-10`), has bold text, a soft shadow and ring, and a bigger icon.
- `src/pages/stores/StoresPage.tsx`: the store card status badge ("publish" / "draft" / …) had the same dark-mode problem. It is now a rounded pill with fixed dark-green text on white for active stores, and a darker translucent pill (`bg-black/60` with blur) for the other statuses, so it stays readable on bright banners. Each badge also has a small status dot. The card banner gradient now starts from a fixed `#002603`, so it no longer looks washed out in dark mode.

### Image dimensions on every upload
- `src/lib/imagePresets.ts`:
  - New `checkImageDimensions(file, preset)`, which follows the API's rule: shape within 3% and at least the preset size.
  - Also adds `imageSizeLabel()`, `presetShape()` and `formatRatio()`. "~" presets now show their real shape (e.g. 1920 × 500 is shown as 3.84:1, not "4:1").
  - Hint text now says "At least 1200 × 1200 px, 1:1 shape" instead of "Recommended".
  - Error messages give the actual and required size, e.g. "Wrong shape: your image is 1920 × 1080 px (16:9), this spot needs 1:1 … Crop it to 1:1 and try again."
- `src/components/dashboard/image-size-badge.tsx` (new): `ImageSizeBadge`, a ruler badge with the required size shown beside every image label.
- The check runs before upload, and the badge is shown, on:
  - category create and edit, brand create and edit, store create and edit (logo and banner)
  - the product gallery, which lists each rejected file on its own line
  - the store / brand page designer (logo, banner, share image)
  - SEO share image, login logo and favicon
  - home hero slots and home-block images
  - profile photo: badge only, since avatars have no size rule
- Shared fields updated: `CategoryFormShell`, `BrandFormShell`, `ShopFormShell`, `ShowcaseImageField`, `BrandingImageDropzone`, `HomeImageField`, `HeroBannerSettingsPanel`, `ProductImageGalleryField`.
- `src/components/ui/sonner.tsx`: toast titles keep line breaks, so multi-file errors are readable.

### Animations
- `package.json` + `src/index.css`: added `tw-animate-css`. It was missing, so dialogs, the confirm popup, sheets, dropdowns, selects and tooltips had no open / close animation even though they use its `animate-in` classes.
- `src/index.css`: `prefers-reduced-motion` turns animations and transitions off everywhere; loading spinners keep spinning.
- `src/layouts/DashboardLayout.tsx` + `src/lib/motion.ts`: route changes fade and rise in (0.25 s, `pageEnter` preset, reduced-motion safe).
- `src/components/ui/button.tsx`: buttons shrink slightly while pressed (`active:scale-[0.97]`); link buttons don't.
- Uploaded image previews fade and zoom in when added or replaced. Product gallery thumbnails zoom on hover.
- `CategoryIconPicker`: the selected icon pops in, and tiles lift on hover and press down when clicked.

### Toast notifications on save
- `package.json`: added `sonner`.
- `src/components/ui/sonner.tsx` (new): brand-themed `Toaster` using the dashboard's own colours, with a matching icon per type.
  - Card colours, Poppins font and radius come from the dashboard theme. A green left border marks success, red marks errors.
  - Shown top-right below the header, with a close button and a 4 s duration. It follows the light / dark theme.
- `src/main.tsx`: mounts `<Toaster />`.
- `src/hooks/use-toast-messages.ts` (new):
  - `useToastMessages(success, error)` shows a toast whenever a page's message changes.
  - `toastNotice({ tone, text })` is for list pages.
- Save toasts (the inline messages stay as well):
  - Edit pages: category, brand, product, store, user (including restrictions) and profile (photo, details, password).
  - Content and settings: SEO, FAQ, Terms, the showcase editor, all site-settings tabs through `SiteSettingsLayout`, history, and the SMS, email, payment, social login and shipping panels.
- Create pages (product, store, brand, category): a "… created" toast before redirecting, and an error toast when creating fails.
- Orders, reviews, products and categories lists: the old notice banners are replaced by toasts. The duplicate auto-dismiss code and unused imports are gone.

### Clearer category icon picker
- `src/components/categories/CategoryIconPicker.tsx` (used on category create and edit):
  - New "Selected icon" card at the top showing a large preview, the icon's name and group, "Show in list" and "Remove icon". When nothing is picked, it says so.
  - Every tile now shows its name, and the selected tile is solid brand colour with a check.
  - The list scrolls to the current icon when the page opens.
  - A notice with "Show it" appears when the search or group filter hides the selected icon.
  - The footer shows the icon's readable name instead of the internal one (e.g. `FolderTree`).

### Remove a category cover photo
- `src/pages/catalog/categories/CategoryEditPage.tsx`: new "Remove photo" action on the cover dropzone. It asks for confirmation with `useConfirm`, then calls `DELETE /api/dashboard/categories/:id/image`, so the category goes back to using only its icon.
- `src/components/categories/CategoryFormShell.tsx`: the dropzone's remove button is now styled as destructive, with a trash icon and the label "Remove photo". The create page uses the same button.

### API health badge polling
- `src/components/ApiHealthBadge.tsx`: still shown to signed-in staff in production, but skips the 30 s check while the tab is hidden and re-checks when the tab becomes visible again.

### Dependency fix (DB-11)
- Root `package.json` `pnpm.overrides` pins `source-map-js >=1.2.2` (pulled in by `@tailwindcss/vite`). No dashboard code changed.

### Security re-audit
- `SECURITY_AUDIT.md`: re-checked DB-01 – DB-07; all still open (DB-08 stays fixed). Added DB-11 (`source-map-js` via `@tailwindcss/vite`). Root `SECURITY_AUDIT.md` counts updated. No code changed.

### Categories: export / import with cover images
- `src/pages/catalog/categories/CategoriesPage.tsx`: Export menu (ZIP with cover images, or CSV with image links; follows the current search / status filter), Import button and a notice bar. Shown according to `permissions` from `GET /api/dashboard/categories` (super_admin, admin, moderator).
- `src/components/categories/CategoryImportDialog.tsx` (new): shadcn `Form` + Zod, accepts `.csv` or `.zip`, import mode, template download, dry-run preview with created / updated / new-cover counts and per-row errors, then a warning confirm before applying. Helper text says images are always resized on the server.
- `src/lib/validators/categoryBulk.ts` (new): file pre-check (CSV ≤2 MB, ZIP ≤25 MB, type + name) and the form schema.
- `src/lib/categories.ts`: `CategoryBulkPermissions`, `CategoryImportRow`, `CategoryImportResult` types.

### Live preview header fix (create / edit forms)
- The preview card under the header was meant to overlap it, but the header was positioned and painted on top, hiding the card's top edge. The overlap block is now `relative z-10`, and the header uses the solid `#14361c` (blur blobs removed) to match the role banners. Files: `components/categories/CategoryFormShell.tsx`, `components/products/ProductFormShell.tsx`, `components/brands/BrandFormShell.tsx`, `components/shops/ShopFormShell.tsx`, `pages/account/ProfilePage.tsx`, `pages/access/UserEditPage.tsx`; `pages/stores/StoresPage.tsx` hero switched to the same solid colour.

### Products: CSV export / import and bulk edit
- `src/pages/catalog/products/ProductsPage.tsx`: Export menu (all / filtered / selected), Import button, per-card checkboxes with select-all, and a selection bar with Bulk edit, Export selected and Delete selected. Buttons follow the `permissions` returned by `GET /api/dashboard/products`, so each role only sees what the API allows. Bulk delete asks for confirmation through `useConfirm`.
- `src/components/products/ProductImportDialog.tsx` (new): shadcn `Form` + Zod (CSV type / name / 2 MB pre-check), import mode select, template download, server dry-run preview with per-row errors and warnings, then a warning confirm before applying.
- `src/components/products/ProductBulkEditDialog.tsx` (new): shadcn `Form` + Zod; every field defaults to "Keep current". Price (set / ±% / ±৳) and stock (set / add / remove) are hidden for moderators. Confirms before applying and reports skipped products.
- `src/components/products/productCsvDownload.ts` (new): `saveBlob()` download helper.
- `src/lib/validators/productBulk.ts` (new): import and bulk-edit schemas, CSV limits mirrored from the API, `toBulkChanges()`.
- `src/lib/products.ts`: `ProductBulkPermissions`, `ProductImportResult`, `ProductBulkResult` types.

### Solid role banners instead of gradients
- `src/pages/overview/RolePage.tsx`: the Super Admin / Admin / Moderator / Vendor hero is now one solid, muted green per role (`#14361c`, `#1e4a2a`, `#33483a`, `#1f4740`) instead of a three-stop gradient with blurred glow circles. Config fields `accent` / `heroClass` replaced by `heroBg` / `heroInk`; the white "Your role" badge and primary button use the matching banner colour for text (they used `text-brand-deep`, which turns light green in dark mode).
- `src/components/dashboard/page-shell.tsx`: `PageHero` uses the same solid `#14361c` with a thin border and soft shadow; glow circle removed.

## 2026-10-08

### Login page redesign
- `src/pages/auth/LoginPage.tsx`: new split layout with a plain dark-green brand panel on the left (logo, one short line about the dashboard, footer) and a left-aligned form on the right. On mobile it's one column. The form now uses shadcn `Form` + react-hook-form + `zodResolver`, has a password show/hide toggle, a left-border session-expired notice, inline field errors, and a "Customer sign-in" link. The page is wrapped in `MotionProvider` because `/login` sits outside `DashboardLayout`, and without it `FadeUp` stayed at opacity 0.
- `src/lib/validators/auth.ts` (new): `staffLoginSchema` with `withSafeInput` on identifier and password, plus length limits. Closes audit item DB-08 (`SECURITY_AUDIT.md`).

### Security audit
- `SECURITY_AUDIT.md`: new findings tracker (DB-01 – DB-10) from `npm audit` + code review; rolled up in the root `SECURITY_AUDIT.md`. No code changed.
- `AGENTS.md`: points to the audit file.

## 2026-10-01

### Overview page: charts + visitor world map

- `src/pages/overview/HomePage.tsx`: rebuilt — 7 / 30 / 90-day range (kept in `?range=`), refresh, action alerts (pending orders, reviews, low stock), KPI cards with sparklines and change vs previous period, secondary stats, sales & traffic chart, orders-by-status / payment / device charts, visitor world map + top countries, sales by category, best sellers, recent orders, top pages + traffic sources, low stock, quick links.
- `src/components/overview/OverviewCharts.tsx`: Recharts charts built on the shadcn chart wrapper (`KpiCard`, `TrendChart`, donuts, payment + category bars, `ChangeBadge`).
- `src/components/overview/WorldMap.tsx`: lazy-loaded choropleth (d3-geo Equal Earth + world-atlas 110m TopoJSON, ISO alpha-2 → numeric via `i18n-iso-countries`) with hover tooltip and legend; local / unknown traffic is listed but not mapped.
- `src/components/ui/chart.tsx`: shadcn chart component (Recharts 3).
- `src/lib/overview.ts`: response types, labels, compact formatters.
- `src/index.css`: `--chart-1…6` and `--map-empty` tokens (light + dark).
- `package.json`: added `recharts`, `d3-geo`, `topojson-client`, `world-atlas`, `i18n-iso-countries` (+ types), installed with pnpm.

### Fix: FAQ / Terms editors crashed on load

- `src/pages/content/FaqPageEditor.tsx`, `TermsPageEditor.tsx`: `useFieldArray` seeds an empty `content` object before the loaded page is reset into the form, so the form rendered early and `hero.subtitle.length` threw (blank screen). The form now waits for a `hydrated` flag set after `form.reset()`; list / counter reads tolerate missing values.
- `src/components/content/ContentPageSections.tsx`: subtitle counter guards `undefined`.
- `src/components/dashboard/site-header.tsx`: breadcrumb titles for `/seo`, `/content/faq`, `/content/terms` (were showing "Dashboard").

### FAQ & Terms page editors

- `src/pages/content/FaqPageEditor.tsx` (`/content/faq`): hero, layout (accordion / grid, search, topic nav, open first), categories with nested questions (add, reorder, hide, delete with confirm), help box, SEO + publish.
- `src/pages/content/TermsPageEditor.tsx` (`/content/terms`): hero, effective date, intro, TOC / numbering switches, sections (add, reorder, hide, delete with confirm), help box, SEO + publish.
- `src/components/content/`: shared `ContentPageSections` (hero, help box, SEO, status aside with search preview, row actions) and `useContentPage` hook. "Reset to default" asks for confirmation.
- `src/lib/contentPages.ts`, `src/lib/validators/contentPage.ts`: types, limits and Zod schemas mirroring the API.
- `src/lib/rbac.ts`: `CONTENT_PAGE_ROLES` (super_admin, admin). `App.tsx`: routes. `app-sidebar.tsx`: "FAQ page" / "Terms page" links; group renamed "Marketing & content".

### SEO settings page + store / brand page designer
- New `src/pages/marketing/SeoSettingsPage.tsx` at `/seo` (super_admin + admin): title template, per-page defaults (home, shop, stores, brands), social sharing image (removal confirmed), Google / Bing verification, site-wide noindex (warning confirm), live Google + share previews (`src/components/seo/SeoPreview.tsx`). New `src/lib/seo.ts`, `src/lib/validators/seo.ts`.
- SEO fields moved off **Settings → Identity / Social sharing**: those tabs now show `SeoMovedNotice` linking to `/seo`; `validators/siteSettings.ts`, `settingsContext.ts`, `GeneralSettingsForm.tsx` no longer send them.
- New `src/components/showcase/ShowcaseEditor.tsx` (tabs: Branding, Layout, About & contact, Policies, Announcement, SEO; jumps to the tab with the first error; accent contrast warning; section reorder/toggle; noindex warning confirm), `ShowcasePreview.tsx`, `ShowcaseImageField.tsx` (upload / replace / remove with confirm; copy says images are always resized on the server). New `src/lib/showcase.ts`, `src/lib/validators/showcase.ts` (shadcn Form + Zod + safe-input).
- New `src/pages/stores/StoreDesignPage.tsx` at `/stores/:slug/design` (vendor for own store, super_admin/admin for any; "Admin override" badge) and `src/pages/catalog/brands/BrandShowcasePage.tsx` at `/brands/:id/showcase` (super_admin/admin, or the vendor of the linked store).
- New `src/components/brands/BrandLinkedStoreCard.tsx` on `BrandEditPage`: super_admin/admin link a brand to one store; moving or unlinking asks through a warning `useConfirm()`. `BrandEditPage` also shows "Customize brand page" when `permissions.showcase`.
- `BrandsPage.tsx`: vendor "All brands / My brands" toggle (`/brands?mine=1`), "Customize page" action, linked store shown on cards. `src/lib/brands.ts`: `vendor`, `banner`, `tagline`, `BrandPermissions`; `validators/brand.ts`: `brandOwnerSchema`.
- `StoresPage.tsx`: "Customize page" on every card; create / edit only for super_admin + vendor (admins go to the design page). `StoreEditPage.tsx`: "Customize store page" button.
- `src/lib/rbac.ts`: `STORE_MANAGE_ROLES`, `STORE_DELETE_ROLES`, `SEO_ROLES`, `BRAND_SHOWCASE_ROLES`, `BRAND_OWNER_ROLES`; `STORE_ROLES` now includes admin. `src/App.tsx` routes split accordingly. `src/lib/imagePresets.ts`: `brandBanner`.
- `app-sidebar.tsx`: "Marketing & SEO" group (Search & SEO; vendor-only "My store page" and "My brands").

### Product review moderation (Support & Quality)
- New `src/pages/support/ReviewsModerationPage.tsx` (+ `index.ts`) at `/support/reviews` (`/reviews` redirects): tabs All / Pending / Approved / Hidden with counts, flagged-only toggle, search, rating filter, desktop table and mobile cards (product thumb + title, stars, customer name/email/phone, Verified Purchase pill, status badge).
- Row actions: view, open on storefront, approve, hide/show, reject (admins), flag/clear flag, vendor reply, delete. Delete asks through `useConfirm()` and is disabled with a tooltip for moderators; vendors don't see it.
- New `src/components/reviews/` (`ReviewStars`, `ReviewBadges`, `ReviewReplyDialog` — shadcn Form; removing a reply is confirmed).
- New `src/lib/reviews.ts` (types, status meta, `reviewStatusBlockReason` mirroring the API rules) and `src/lib/validators/review.ts`.
- `src/lib/rbac.ts`: `REVIEW_ROLES`, `REVIEW_FLAG_ROLES`, `REVIEW_REPLY_ROLES`, `REVIEW_DELETE_ROLES`.
- `src/App.tsx`: new route; `src/components/dashboard/app-sidebar.tsx`: "Support & Quality" group with "Product reviews".

### Pages reorganized into feature domains (RBAC-aligned)
Route URLs and effective access are unchanged; only file locations, imports, and guard grouping changed. Moves done with `git mv` to keep history.
- `src/pages/LoginPage.tsx` → `src/pages/auth/LoginPage.tsx`
- `src/pages/HomePage.tsx` → `src/pages/overview/HomePage.tsx`
- `src/pages/RolePage.tsx` → `src/pages/overview/RolePage.tsx`
- `src/pages/ProfilePage.tsx` → `src/pages/account/ProfilePage.tsx`
- `src/pages/NotificationsPage.tsx` → `src/pages/account/NotificationsPage.tsx`
- `src/pages/OrdersPage.tsx` → `src/pages/orders/OrdersPage.tsx`
- `src/pages/ProductsPage.tsx`, `ProductCreatePage.tsx`, `ProductEditPage.tsx` → `src/pages/catalog/products/`
- `src/pages/CategoriesPage.tsx`, `CategoryCreatePage.tsx`, `CategoryEditPage.tsx` → `src/pages/catalog/categories/`
- `src/pages/BrandsPage.tsx`, `BrandCreatePage.tsx`, `BrandEditPage.tsx` → `src/pages/catalog/brands/`
- `src/pages/ShopsPage.tsx` → `src/pages/stores/StoresPage.tsx`; `ShopCreatePage.tsx` → `stores/StoreCreatePage.tsx`; `ShopEditPage.tsx` → `stores/StoreEditPage.tsx` (file names now match the `Store*` exports)
- `src/pages/UsersPage.tsx`, `UserEditPage.tsx` → `src/pages/access/` (staff management)
- `src/pages/settings/` → `src/pages/system/settings/` (System Settings, super_admin only):
  - root: `SiteSettingsLayout.tsx`, `settingsContext.ts`, `settingsTabs.ts`, `GeneralSettingsForm.tsx`, `index.ts`
  - `storefront/`: `IdentitySettingsPage`, `HeaderSettingsPage`, `FooterSettingsPage`, `HomeSettingsPage`, `ShopSettingsPage`, `SocialShareSettingsPage`
  - `integrations/` (credential-bearing): `SocialLoginSettingsPage`, `SmsGatewaySettingsPage`, `EmailProviderSettingsPage`, `PaymentSettingsPage`, `ShippingSettingsPage`
  - `tracking/`: `AnalyticsSettingsPage`, `PixelsSettingsPage`
  - `audit/`: `HistorySettingsPage`
  - All 14 sub-folder pages: `./settingsContext` / `./GeneralSettingsForm` imports → `../`.
  - `index.ts` re-exports from the new sub-folders.
- New barrels: `src/pages/{auth,overview,account,orders,catalog,stores,access}/index.ts`.
- New `src/lib/rbac.ts`: route role lists named after the `TARGET_REQUIREMENTS.md` §2 matrix (`SYSTEM_SETTINGS_ROLES`, `STAFF_MANAGEMENT_ROLES`, `ORDER_ROLES`, `PRODUCT_ROLES`, `TAXONOMY_VIEW_ROLES`, `TAXONOMY_MANAGE_ROLES`, `STORE_ROLES`, `NOTIFICATION_ROLES`, `OVERVIEW_ROLES`, `WORKSPACE_ROLES`), matching the backend's current `requireRoles(...)`.
- `src/App.tsx`: imports from the domain barrels; route tree regrouped into one `ProtectedRoute` block per domain using `lib/rbac.ts` (settings, users, and the super-admin workspace are now separate blocks); `OverviewGate` uses `OVERVIEW_ROLES`.
- `src/components/ProtectedRoute.tsx`: `roles` prop accepts `readonly StaffRole[]`.
- `AGENTS.md`: new `pages/` tree, `lib/rbac.ts`, and the "Pages & routes" convention.

### Docs
- Added `AGENTS.md` and this `CHANGELOG.md`.
- `Dockerfile`: copies `backend-api/package.json` after the backend folder rename.

### Invoice brand logo
- `public/logo/niyenin-print.png`: trimmed Niyenin wordmark (566×225).
- `src/lib/siteBranding.ts`: `PRINT_LOGO`, synchronous `getPrintBranding()`; `invalidateSiteBrandingCache` now refetches.
- `src/components/orders/printInvoices.ts`: header shows the logo + "INVOICE" label, keeps colours when printing, waits for images (max 2.5 s) before `print()`. Signature is now `printInvoices(orders)`.

### Delete confirmation modal everywhere
- New `src/components/providers/ConfirmProvider.tsx` with `useConfirm()`; mounted in `src/main.tsx`.
- Replaced `window.confirm` in BrandEditPage, CategoryEditPage, ProductEditPage (also on remote image remove), ShopEditPage (store delete, clear history), HistorySettingsPage, SiteNavMenuEditor.
- Added confirms to notification removal (`notifications-menu.tsx`, NotificationsPage).

### Order deletion
- `src/lib/orders.ts`: `ORDER_DELETE_ROLES`, `orderDeleteBlockReason()`.
- `src/pages/OrdersPage.tsx`: "Delete order" row action, "Delete Selected" bulk action, delete from drawer and detail page — all behind the confirm modal; disabled with the reason when not deletable.
- `src/components/orders/OrderDetailPanel.tsx`: optional `onDelete` / `deleting` props.

### Order Management page
- `src/pages/OrdersPage.tsx`: KPI cards, search + filters, status tabs with counts, table with selection, bulk bar (status, export, print), detail drawer, status dialog, pagination, detail page.
- `src/components/orders/*`: `OrderBadges`, `OrderDetailPanel`, `OrderStatusDialog`, `printInvoices`, `useOrderActions`.
- `src/lib/api.ts`: `apiDownload()` for CSV export.
- `src/lib/validators/order.ts`: Zod schemas for status/tracking forms.
- KPI cards stack on mobile (`flex-col sm:flex-row`).

### Payment gateways
- Clear message when the test call returns `PAYMENT_MODE_MISMATCH` (sandbox vs live).

### Image hints
- `src/lib/imagePresets.ts`: recommended ratio and pixel size (e.g. 300×300) per upload type, shown on every image dropzone.

## Earlier

- `src/pages/settings/ShopSettingsPage.tsx`: default products-per-page for the storefront shop.

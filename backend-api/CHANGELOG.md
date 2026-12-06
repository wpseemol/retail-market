# backend-api — Changelog

Every change made to this app is recorded here, newest first.
Format: date heading, then one bullet per change with the files touched.

## 2026-12-06

### Support tickets: super admin sees every tier, replies only if he steps in

- `src/lib/support.ts`: `staffTicketScope` returns every ticket for `super_admin` (moderators / admins keep their own tier); new `staffOwnTierScope`; `staffCanActOn` lets the super admin act on any tier.
- `src/routes/dashboardSupport.ts`: the list adds `all_tiers`; his unread badge and `summary.unread` count only tier 3; opening a lower tier's ticket no longer clears its unread flag; `permissions` gains `own_tier` / `stepping_in` and only the holding tier can escalate. His first reply on a lower tier leaves an internal "stepped in" note and does not take over the assignment or clear that tier's unread flag. `API.md` / `AGENTS.md` updated. Moderator and admin behaviour is unchanged.

### Chats: deleted chats go to admins only, auto-removed after the delete

- Migration `20261207010000_chat_closed` (applied locally): `store_chats.closed` (+ index) with a backfill for chats already deleted. Set on delete, cleared by the next message (`postChatMessage`).
- `src/routes/storeChat.ts` / `src/lib/storeChat.ts`: closed chats are hidden from the store team and moderators (lists, unread, `resolveChatAccess` → 404); admins and super admins still open them. Store owners can delete their website-support chat (existing `DELETE /conversations/:id`).
- `src/lib/chatRetention.ts`: the clean-up now removes closed chats `retention_months` after `customer_deleted_at` (chats nobody deleted are kept); new `countHeldChats`.
- `src/routes/dashboardChatData.ts`: overview and export open to admin + super admin (`can_configure`, `held_count`, export adds the person's role); `PATCH` and `POST /purge` stay super-admin only. `API.md` / `AGENTS.md` updated.

### Chats: closed when the shopper deletes them

- `src/lib/storeChat.ts`: `toPublicChat` returns `closed` / `closed_at` (hidden by the shopper). `src/routes/storeChat.ts`: `POST /conversations/:id/messages?as=store` answers `409 CHAT_CLOSED` for a closed chat; deleting a chat pushes `{ type: "closed", chat_id }` to the store team and staff. `src/lib/chatSocket.ts`: new `closed` event type. The shopper writing again (or `POST /direct`) reopens it. `API.md` / `AGENTS.md` updated.

### Platform messages labelled with the brand name

- `src/routes/storeChat.ts`: the sender name for direct messages and the store-owner bell notification title now say "Niyenin support". `API.md` and `AGENTS.md` label names updated.

### Chats: website-support messages and direct messages

- Migration `20261207000000_chat_message_staff` (applied locally): `store_chat_messages.staff` (boolean, default false) with a backfill for old replies in support chats and for admin / moderator replies in store chats.
- `src/lib/storeChat.ts`: messages expose `staff`; `postChatMessage` takes `staff`. `src/routes/storeChat.ts`: a store-side reply is `staff` when the chat is a support chat or the sender is not on the store's team (super admin / admin oversight). New `GET /direct/targets` and `POST /direct` (super admin / admin only) let website support write first to a shopper or store owner (support chat, bell notification for store owners). `GET /unread-count?as=store` also counts unread website-support messages for store owners. `src/validators/storeChat.ts`: `directChatSchema`, `directTargetsQuerySchema`.
- `src/lib/chatSocket.ts`: `emitToChatCustomer` — support-chat events also reach the shopper's dashboard (store-side) socket, so a store owner gets website-support messages and typing live. `src/routes/dashboardChatData.ts`: export marks these messages as `website_support`.
- `API.md`: documented.

### Chats: product cards inside messages

- Migration `20261206230000_chat_message_product`: `store_chat_messages.product_id` (FK, SET NULL) and a data fix that turns old `About this product: … /shop/<slug>` text messages into cards.
- `src/lib/storeChat.ts`: messages carry `product` (`messageInclude`, `toPublicChatProduct`); `postChatMessage` takes `productId` (replaces `contextBody`), saves the card on the message and re-points the chat's product.
- `src/routes/storeChat.ts` + `src/validators/storeChat.ts`: starting from a product puts the card on the shopper's first message; `POST /conversations/:id/messages` accepts `product_id` (shoppers only; same-store products in store chats).
- `src/routes/dashboardChatData.ts`: the export lists each message's product.
- `API.md`: documented.

### Chats: shopper delete, auto-delete retention, super admin backup

- Migration `20261206220000_chat_retention`: `store_chats.customer_deleted_at` and singleton table `chat_settings` (`retention_months`, `last_purge_at`, `last_purge_count`).
- `src/routes/storeChat.ts`: `DELETE /api/chat/conversations/:id` hides a chat for the shopper only; hidden chats drop out of the shopper's list and thread, and new messages bring them back showing only what is newer (`hiddenFromCustomer` in `src/lib/storeChat.ts`). A product line is added again when a hidden chat is restarted from a product.
- `src/lib/chatRetention.ts` (new): clean-up that deletes chats idle for 1 / 2 / 3 / 6 months, started from `server.ts` (90 s after boot, then every 6 h).
- `src/routes/dashboardChatData.ts` + `src/validators/dashboardChatData.ts` (new, `super_admin`): overview, set retention, purge now, and `export?format=json|csv` with shopper name, email and phone for review / training.
- `API.md`: documented all of it.

### Chats: product line with link, customer avatar preset

- `src/routes/storeChat.ts`: starting a chat from a product page now also saves `About this product: <name>` + the storefront product URL (`FRONTEND_URL/shop/<slug>`) before the shopper's message when the product is new to the chat.
- `src/lib/storeChat.ts`: `postChatMessage` accepts `contextBody` (saved + pushed first, one unread / one notification); `chat.customer` now includes `avatar_preset` (shoppers with a built-in avatar had no image in the dashboard).
- `API.md`: documented both.

### Chat: super admin and admin can see and answer every chat

- `src/lib/storeChat.ts`: new `ChatScope` kind `all` (super admin / admin), `isChatOversight`, `resolveChatAccess(…, role)` now returns `member`; `toPublicChat` adds `oversight` (and reports `unread: 0` for chats the viewer only oversees). Message / read events go to `chatRecipientIds` (team + oversight staff).
- `src/lib/chatSocket.ts`: `oversightIds` / `chatRecipientIds` (30 s cache). Oversight staff never count toward store presence. Typing relay lets them in.
- `src/routes/storeChat.ts`: list / thread / reply / ws-ticket / unread-count work for `super_admin` and `admin`; opening a chat that is not theirs does not mark it read, and their unread badge only counts their own store.
- `API.md`: documented the visibility rules.

### Side promo image from a product

- `src/routes/dashboardHomeHero.ts`: `POST /api/dashboard/home-hero/images/side_product/from-product` (`{ product_id }`, `super_admin` / `admin`) sets the side card product image from a catalog product's thumbnail and deletes the previous side image.
- `src/lib/heroProductImage.ts` (new): `composeSideProductImage` fits the photo inside the `heroSideProduct` box with margin on a transparent 440 × 480 canvas, so it passes the normal finalize pipeline (size check, resize, WebP, ≤ 1 MB).
- `API.md`: documented the endpoint.

### Hero slider: animation times, 4 SVG cursors + sizes, slide transition removed

- `src/lib/homeBlocks.ts`, `src/validators/homeBlocks.ts`: `hero_slider` drops `transition` / `transition_ms` (removed `HERO_SLIDER_TRANSITIONS`); adds `image_animation_ms` / `text_animation_ms` (300–2000), `cursor_style` (`triangle` | `arrow` | `ring` | `diamond` | `custom`) and `cursor_size` (`small` | `medium` | `big`). Defaults keep older content valid; old keys are stripped on the next save.
- `src/routes/publicHomeBlocks.ts`: first-run seed matches the new shape.
- `API.md`: updated the `hero_slider` block docs.

### Hero slider: image + text animations and cursor icon

- `src/lib/homeBlocks.ts`: `HERO_SLIDER_IMAGE_ANIMATIONS` (4), `HERO_SLIDER_TEXT_ANIMATIONS` (3), `HERO_SLIDER_CURSOR_HOTSPOTS`; the default `hero_slider` gets `image_animation`, `text_animation`, `cursor_image` (empty), `cursor_hotspot`.
- `src/validators/homeBlocks.ts`: Zod fields for all four (defaults keep older saved content valid). `cursor_image` is restricted to plain path/URL characters because it ends up in a CSS `url()`.
- `src/lib/imageOptimize.ts`: new `heroCursor` preset (48 × 48, PNG) mapped to `hero_slider.cursor_image`, so uploads are shape/size-checked and resized.
- `src/routes/publicHomeBlocks.ts`: first-run seed includes the new fields.
- `API.md`: documented the fields and the cursor upload.

### Hero slider: choose the animation
- `src/lib/homeBlocks.ts`: `HERO_SLIDER_TRANSITIONS` (`slide`, `fade`, `zoom`, `slide_vertical`); default block gets `transition: "slide"`, `transition_ms: 700`.
- `src/validators/homeBlocks.ts`: `hero_slider` accepts `transition` (enum, default `slide`) and `transition_ms` (300–1500, default 700). Older saved content without them keeps working.
- `src/routes/publicHomeBlocks.ts`: the first-run seed includes the new fields. `API.md` documents them.

### Home hero is now a slider (`hero_slider` block)
- `src/lib/homeBlocks.ts`: new block key `hero_slider` with a default camera slide (price `৳18,099`); `autoplay_ms` + up to 8 `slides`.
- `src/validators/homeBlocks.ts`: `hero_slider` Zod schema (safe strings, `cta_href` must be a storefront path, Taka-only `price_label`, 1–8 slides).
- `src/lib/imageOptimize.ts`: `hero_slider.product_image` → `heroMainProduct` (880 × 700), `hero_slider.bg_image` → `heroMainBg` (1600 × 700), so uploads are size-checked and resized.
- `src/routes/publicHomeBlocks.ts`: first run seeds slide 1 from the existing `home_hero_banners` main banner (copy, price, images), so nothing resets. No schema change, no migration.
- `API.md`: documented the `hero_slider` block; `/api/home/hero` `main` is now the legacy fallback.

### Taka-only price labels on the home hero and promo slider
- `src/routes/publicHome.ts`: default hero `main_price_label` changed from `$ 180.99` to `৳18,099`.
- `src/validators/homeHero.ts`: new `isForeignCurrency` / `TAKA_ONLY_MESSAGE`; `main_price_label` rejects `$ € £ ¥`, `USD`, `dollar` (400 with a field error).
- `src/validators/homeBlocks.ts`: promo slider slide `price` uses the same Taka-only check.
- `API.md`: documented the rule on `PATCH /api/dashboard/home-hero`.
- Data: stored hero price label (was `$ 180.99`) updated to `৳18,099` through the dashboard endpoint.

### Settings → Shop: price format for product cards and the product page
- `prisma/schema.prisma` + migration `20261206210000_shop_price_formats`: `site_settings.shop_card_price_format` and `shop_page_price_format` (`code` | `tk` | `symbol_after` | `symbol_before`, default `code`).
- `src/validators/siteSettings.ts`, `src/routes/dashboardSiteSettings.ts` (read, save, history), `src/routes/publicSiteSettings.ts` (`shop.card_price_format` / `shop.page_price_format`, `normalizePriceFormat` falls back to `code`).
- `API.md`: documented both fields.

### Security audit: fixes across auth, sessions, uploads, orders and reviews
- `src/routes/dashboardKyc.ts`: `POST /reveal` treated the password check's result object as always "ok", so any password revealed the KYC provider secrets. Now returns the guard's status/body on failure.
- `src/lib/richHtml.ts`: rich HTML is rebuilt from an allowlist tokenizer (tags + attributes), stray `<` / `>` escaped, entity-hidden `javascript:` and `//host` / `/\host` links rejected (BE-09).
- `src/lib/productCatalog.ts`: `cost_price` removed from public product JSON (BE-23).
- Stock is reserved when an order is placed and released once on cancel / delete: `prisma/schema.prisma` `Order.stock_reserved` (migration `20261206200000_order_stock_reserved`), new `src/lib/orderStock.ts`, `src/routes/customerOrders.ts` (atomic `stock_qty >= qty` update, `409 ITEM_UNAVAILABLE`), `src/routes/dashboardOrders.ts` (status → cancelled and deletes run in a transaction) (BE-12).
- `src/validators/customerAuth.ts`: bounded the `select … from` and `preg_replace /e` safe-input patterns so long strings can't stall the regex engine.
- `src/routes/dashboardHomeBlocks.ts`: image `field` paths reject `__proto__` / `prototype` / `constructor`, and `setByPath` refuses inherited keys (prototype pollution).
- `src/lib/rateLimit.ts`: the login account bucket now keys on the field each route actually reads (`customerLoginAccountLimiter`, `staffLoginAccountLimiter`); before, sending a random `identifier` next to `email` gave unlimited storefront guesses. New `credentialCheckLimiter` (10 / 15 min / user) on `/api/auth/me/password`, `/api/dashboard/auth/change-password`, `/2fa/disable`, `/2fa/recovery-codes`.
- `src/routes/dashboardAuth.ts`: 6 authenticator attempts / 15 min per account on `/login/2fa` and `/2fa/confirm`, keyed by the verified token.
- `src/lib/password.ts` + both login handlers: dummy bcrypt compare when the account doesn't exist, so response time doesn't reveal registered emails (BE-17, login part).
- Sessions (BE-11): `src/middleware/auth.ts` rejects access tokens whose `sid` session is revoked (`401 SESSION_REVOKED`); `src/lib/userSession.ts` adds `revokeSession`, `revokeUserSessions`, `revokeSessionByRefreshToken`, `handleLogout`; new `POST /api/auth/logout` and `POST /api/dashboard/auth/logout`; password change and 2FA enable/disable sign out other sessions.
- `src/lib/userSession.ts`: customer refresh keeps the same refresh token. The storefront refreshes in Server Components where the rotated token was lost, so the next refresh looked like token theft and logged shoppers out about an hour after sign-in.
- `src/controllers/customerAuthController.ts`: social sign-in that links to an account whose email was never verified now clears that password and revokes its sessions (BE-08).
- `src/server.ts`: `/uploads/seller-kyc` is blocked after decoding + normalising the path (`seller%2Dkyc`, `//seller-kyc`, `products/../seller-kyc` used to slip past the raw prefix check); static serving denies dotfiles and directory indexes; explicit `express.json({ limit: "100kb" })`. `src/lib/categoryCsv.ts` won't read KYC files as category images.
- `src/routes/dashboardOrders.ts`: vendors see only their own order lines, no customer email/phone/street address and no payment transaction ids, in list, detail and CSV (BE-13).
- `src/routes/dashboardVendors.ts`: a vendor-created store is always `pending`; only super admin can create it `active` (BE-18, first half).
- Reviews (BE-07, partly): `src/lib/productReviews.ts` matches signed-in callers by account only and guests only against guest orders/reviews; `src/routes/productReviews.ts` `check-eligibility` no longer returns `orderId`, and `authorName` is shortened (`Rahim K.`).
- `src/lib/env.ts`: production refuses `.env.example` placeholder secrets even when they are long enough.
- `src/lib/imageOptimize.ts`: `limitInputPixels` (50 MP) on every sharp decode (decompression bombs).
- `src/lib/token.ts`, `src/lib/totp.ts`, `src/lib/chatSocket.ts`: `jwt.verify` pinned to `HS256` (BE-19).
- `API.md`: session revocation, logout endpoints, new rate limits, vendor order view, review identity rules, store status, upload privacy. `SECURITY_AUDIT.md` statuses updated.

### Chat routing: no product → moderators, product → its store

- `prisma/schema.prisma` + migration `20261206190000_chat_product_support` (applied locally): `StoreChat.vendor_id` is nullable (NULL = platform chat answered by moderators) and `product_id` (nullable, FK `SET NULL`) records the product being discussed.
- `routes/storeChat.ts`: `POST /conversations` takes `{ product_id?, store_slug?, message }` — product → the store that sells it (moderators if it has no store), nothing → one support chat per customer for moderators, `store_slug` alone → that store. New `GET /support` presence, `as=store` list / unread / ticket / heartbeat now resolve to the moderators' platform chats for moderators. New codes `PRODUCT_NOT_FOUND`, `PRODUCT_STORE_MISMATCH`.
- `lib/storeChat.ts`: `chatScopeFor`, public chat gets `kind` + `product`; `lib/chatSocket.ts`: `storeMemberIds` / `storePresence` accept `null` (active moderators, key `"0"`), moderators broadcast support presence; `validators/storeChat.ts`. Documented in `API.md`.

### Super admin: create verified users and verify email / phone without OTP

- `lib/superAdminReauth.ts` (new): proof the acting super admin must give — authenticator or recovery code when their 2FA is on, otherwise their own login password. Wrong / missing proof returns 400/403 with `REAUTH_*` codes (403, not 401, so the dashboard does not log the admin out).
- `routes/dashboardUsers.ts`: `GET /reauth-method`, `POST /` (create user with `email_verified_at` and, when a phone is given, `phone_verified_at` set; 409 on duplicate email/phone/username) and `POST /:id/verify` (marks email and/or phone verified, consumes pending verification codes). Rate limited (20 / 15 min per super admin), Zod + safe-input on all strings, audit log lines. Super admin only (router guard). No migration. Documented in `API.md`.

### Support: strict moderator → admin → super admin chain

- `lib/support.ts`: `staffTicketScope` / `staffCanActOn` now match only the role's own tier (before, admins also saw tier 1 and the super admin saw everything); `notifyTierStaff` notifies only the role of that tier (new tickets → moderators only, tier 2 → admins only, tier 3 → super admins only).
- `routes/dashboardSupport.ts`: `next_tier` is always `ticket.tier + 1`; moderators can only escalate to admin and admins to the super admin. Documented in `API.md`.
- Existing tier-1 tickets are no longer visible to admins / super admin; they stay with moderators until escalated.

### Social links: URL validation

- `validators/siteSettings.ts`: `social_facebook|twitter|youtube|linkedin|instagram` now must be a safe `http(s)` URL (empty / null still clears it and hides the icon). Documented in `API.md`.

### Sortable social icons

- `prisma/schema.prisma` + migration `20261206180000_social_order`: `site_settings.social_order` (CSV of social keys). Applied with `migrate deploy`.
- `lib/socialOrder.ts` (`normalizeSocialOrder`), `validators/siteSettings.ts` (`social_order` array, unique, enum), `routes/dashboardSiteSettings.ts` (`PATCH /chrome` saves + audits it, returns it, and now calls `revalidateFrontend(["site-settings"])` so footer / top-bar edits show without waiting for the cache), `routes/publicSiteSettings.ts` (`chrome.social_order`). Documented in `API.md`.

### Store chat: customer ↔ store over WebSocket with online status

- `prisma/schema.prisma` + migration `20261206170000_store_chat`: `StoreChat` (unique per store + customer, unread counters) and `StoreChatMessage`. Applied with `migrate deploy`.
- `lib/chatSocket.ts`: `ws` server on `/ws/chat` (noServer upgrade, 60 s JWT ticket, Origin check, frame rate limit, ping/pong), store presence (open sockets or `POST /heartbeat`), customer `watch` subscriptions, typing relay. `lib/storeChat.ts`: serializers, access check, `postChatMessage` (saves, bumps unread, pushes events, notifies offline stores).
- `routes/storeChat.ts` mounted at `/api/chat` (public `GET /stores/:slug` status; everything else behind login), `validators/storeChat.ts` (Zod + safe-input). `server.ts` attaches the socket to the HTTP server (also on Passenger). Added `ws` / `@types/ws`. Documented in `API.md`.

### Backups: delete an archive

- `lib/backup.ts`: `deleteBackup(stamp)` removes one dated backup folder (stamp-validated, path-escape guard, refuses while a backup holds the lock).
- `validators/backup.ts`: `backupDeleteParamsSchema`. `routes/dashboardBackups.ts`: `DELETE /api/dashboard/backups/:stamp` (super_admin, DB role re-checked). Documented in `API.md`.

### Product card theme setting

- `prisma/schema.prisma` + migration `20261206150000_shop_card_theme`: `site_settings.shop_card_theme` (`VARCHAR(24)`, default `classic`). **Run `pnpm db:migrate` / `prisma migrate deploy`.**
- `validators/siteSettings.ts`: `shop_card_theme` enum (`classic`|`minimal`|`elevated`|`soft`|`bold`) on the PATCH body.
- `routes/publicSiteSettings.ts`: `normalizeCardTheme()`, public `shop.card_theme`. `routes/dashboardSiteSettings.ts`: returned + saved + recorded in settings history.
- `API.md`: documented `shop.card_theme` / `shop_card_theme`.

### Support system: live chat, tickets, contact channels

- `prisma/schema.prisma` + migration `20261206120000_support_system`: `SupportTicket` (channel `live_chat`|`ticket`, category, priority, status, `tier` 1–3, requester role, optional store + order, assignee, unread flags), `SupportMessage` (public, `system` event or staff-only `is_internal`), singleton `SupportSettings` (which channels are on + email / phone / WhatsApp contact + hours text). **Run `pnpm db:migrate` / `prisma migrate deploy`.**
- `routes/support.ts` → `/api/support` (customer + vendor): public `GET /channels`, `unread-count`, ticket list / create / detail (`?after=` polling for live chat) / reply / close. Per-role topic lists, own-order check, one open live chat per account, 10 open tickets cap, rate limits.
- `routes/dashboardSupport.ts` → `/api/dashboard/support` (super_admin / admin / moderator): tiered inbox (moderator = tier 1, admin = 1–2, super_admin = all), reply + internal notes, status / priority / assign, escalate to the next tier, `GET|PATCH /settings` (super_admin + admin).
- `lib/support.ts`, `validators/support.ts`: tier rules, shaping (requesters never see internal notes, staff roles or tiers), Zod + `withSafeInput` on every string.
- `server.ts`: mounted both routers. New notification types `support.ticket.new`, `support.chat.new`, `support.escalated`, `support.reply` (staff and vendors; shoppers use the unread badge).
- `API.md`: new "Support" section. `AGENTS.md`: support convention.

## 2026-12-03

### Dev CLI: stop reCAPTCHA + 2FA on local login

- `scripts/dev-auth.ts` + `pnpm auth:dev`: `status` / `captcha|2fa|all off|on` (refuses production). Writes `DEV_BYPASS_RECAPTCHA` / `DEV_BYPASS_2FA` in `.env.dev` + `.env`; captcha also flips `recaptcha_settings.is_enabled`.
- `lib/env.ts`, `lib/recaptcha.ts`, `lib/totp.ts`: honor those flags only when not production (skip captcha UI/verify + staff 2FA login gate). Restart API after env changes.
- Documented in `AGENTS.md` and `.env.example`.

### Dashboard + customer login refresh ~365 days

- Refresh JWT defaults: staff (`super_admin` / `admin` / `moderator`) and `vendor` → `365d` (was `1h` / `7d`); customer refresh stays `365d`. Access TTLs unchanged (`15m` staff, `1h` vendor/customer).
- Updated `lib/env.ts`, `lib/token.ts`, `.env.example`, local `.env` / `.env.dev` / `.env.prod`, and `API.md` session table. Restart the API for env to apply; existing refresh tokens keep their old expiry until re-login.

## 2026-11-18

### cPanel npm install (allowScripts)

- `package.json`: `allowScripts` for `prisma` / `@prisma/client` / `@prisma/engines` / `esbuild` (npm 11+ blocks install scripts by default); removed `packageManager` pnpm pin so cPanel npm is not nudged to Corepack pnpm.
- `.npmrc` notes npm-on-Spaceship; `DEPLOY.md` / `AGENTS.md`: use `npm ci`, never `npm audit fix --force` (Prisma 7).

### cPanel `.env.prod` ready

- Completed `backend-api/.env.prod` for Spaceship/Passenger: all example keys, `STORAGE_DRIVER=local`, empty `REDIS_URL`, removed misplaced `AUTH_SECRET` / `NEXT_PUBLIC_API_URL`, generated `PROXY_IP_SECRET` (must match storefront).
- `DEPLOY.md` env table notes cPanel-only rules (no frontend keys, Redis empty, backup crontab).

### Redis invalidation + PDP reviews cache

- `invalidatePublicCache`: `reviews` tag; product tags also clear shop/brand caches; `page:*` no longer wipes site-settings/home.
- `GET /api/products/:idOrSlug/reviews` uses `cacheJsonGet`; customer create/update/delete revalidate when public.
- Dashboard review moderation tags include `reviews`; category bulk import + brand/category/store writes also clear `products`.
- `docker-compose.prod.yml` + `.env.production.example`: bundled Redis + `REDIS_URL`; API.md catalog cache row lists brand detail/reviews + PDP reviews.

### Redis cache write hygiene

- `cacheJsonGet` no longer stores `null`, error-only JSON envelopes, or bodies over ~1.5 MB (avoids poisoning / Redis bloat).

### Cache invalidation audit fixes

- Product create/update/delete/images + bulk import/edit/delete call `revalidateFrontend(["products", …])`.
- Home CMS block save/reset/image calls `revalidateFrontend(["home"])`.
- Brand detail + reviews GETs use `cacheJsonGet`; invalidate also accepts `home-blocks` / `home-hero` tags.
- Review status/reply/delete clears brands/stores/products public caches.

### Redis public GET cache expansion

- `cacheJsonGet` on products list/detail/price-range, shops list/detail/reviews, home blocks, pages, search suggest; catalog TTL ~90s, search ~20s, pages ~120s.
- Cache keys include route params + query; `invalidatePublicCache` covers products/shops/pages/home.
- Optional Redis service in `docker-compose.db.yml` + `docker-compose.yml`; `.env.example` documents `REDIS_URL`.

### Vendor staff-discovery hardening + seller CSRF

- Shop history for vendors redacts elevated actor email/phone/role (`Niyenin team`); elevated staff still see full `toPublicUser`.
- Review `moderated_by` redacted for vendors (`Niyenin team` / generic admin).
- Become-a-seller mutating routes require `requireCsrf`; API.md updated.

### API route validation hardening

- Orders/reviews id params use `parseBigIntId` (BIGINT max guard); `reviewIdParamSchema` aligned.
- Backups download: Zod `backupDownloadParamsSchema` for `:stamp` / `:kind`.
- Home blocks `:key` via `homeBlockKeySchema` (`z.enum`).
- Shop slug-preview: `exclude_id` in Zod (`productIdField`).
- Staff `POST /2fa/setup`: Zod body for optional `setupToken`.
- Customer auth: route-level `validateBody` + Facebook `signed_request` Zod; addresses: body Zod + id guard.
- New `middleware/validate.ts`, `validators/backup.ts`.

### Footer care FAQ + Become a seller ensure

- `siteChrome`: Customer Care seed order matches design; `ensureFooterBecomeSellerLink` also repairs bad become-seller/FAQ hrefs and ensures both rows exist.

### Deals of the Day CMS slides + image ratios

- `deals_of_day` content: left promo + `autoplay_ms` + `deal_ends_at` + `center_slides[]` / `right_slides[]` (Zod); `repairLegacyDealsOfDayContent` upgrades old sort/limit-only rows and legacy/non-`-v2` art paths.
- Defaults use HQ transparent `/images/deals/*-v2.webp` cutouts.
- Image presets: `homeDealsCenterMain/Thumb` (4:3), `homeDealsRightMain/Thumb` (10:9); nested `homeBlockImagePreset` path matching; API.md updated.

### Promo slider art + image presets

- `homePromoSlide` → 1000×750; `homePromoBg` → 1920×870 (synced with dashboard).
- Defaults use `PromoBannerSlider_Product_2/3.png`; repair upgrades placeholder slide images.

### Promo slider CMS (dynamic slides + admin)

- `promo_slider` defaults: distinct product images per slide; CTA paths `/shop/{slug}`.
- Zod `cta_href` must be a storefront path; legacy `?product=` normalized; `repairLegacyPromoSliderContent` upgrades old same-image seeds.
- `/api/dashboard/home-blocks` + home hero: **`super_admin` and `admin`**.

## 2026-11-17

### Become a seller security hardening

- Block public `/uploads/seller-kyc/*`; auth-only file streams for owner + admin/super_admin; document `file_url` in API responses.
- Rate limits on draft/doc/submit/review; customer-only apply; optimistic lock on submit/approve/reject; require identity docs before approve; reuse rejected drafts (no duplicate rows).
- KYC serializer no longer leaks storage keys; S3 KYC objects use `private, no-store`; serve checks `seller_kyc` + `seller-kyc` path; approve requires `staff_checklist_confirmed`; orphan file cleanup if DB write fails after upload.

### Become a seller + footer cleanup

- `lib/siteChrome.ts`: removed Find-it-fast “Quick Links” → `/shop`; ensure deletes existing rows; Customer care “Become a seller” → `/become-seller`.
- Prisma `SellerApplication` / `SellerApplicationDocument` / `KycSettings` + `seller_kyc` media; migration `20261117200000_seller_applications_kyc`.
- Customer `/api/seller-applications` (terms, me, draft, document upload, submit) + dashboard queue `/api/dashboard/seller-applications` (admin/super_admin approve/reject) + Settings `/kyc` (staff vs paid API stub).
- `API.md` documents staff authenticity checklist and optional paid KYC.

### Docker Mailpit + SMS catcher for local OTP testing

- Root `docker-compose.db.yml`: Mailpit (SMTP 1025 / UI 8025) and `dev/sms-catcher` (BulkSMSBD-shaped inbox on 8026) alongside MySQL/phpMyAdmin; `pnpm docker:db` / `pnpm docker:dev` build and start them.
- `.env.example` + `backend-api/.env.example`: local SMTP → Mailpit, SMS → catcher; README / `AGENTS.md` document the inboxes.

### CSRF + Google reCAPTCHA on auth forms

- `lib/csrf.ts` + `middleware/csrf.ts` + `routes/csrf.ts`: signed CSRF tokens (`GET /api/csrf`, cookie `rm_csrf`); `requireCsrf` on customer login/register and dashboard password login. Works in dev (no Secure cookie) and prod (`Secure`).
- `prisma` `RecaptchaSettings` + migration `20261117120000_recaptcha_settings`; `lib/recaptcha.ts` siteverify; dashboard CRUD `/api/dashboard/site-settings/recaptcha` (+ reveal); public `GET /api/auth/captcha-config`.
- Login/register verify `captchaToken` when enabled (v2 checkbox or v3 score; default version **v2**). CORS allows `X-CSRF-Token`.
- Hardening: CSRF cookie `HttpOnly` + constant-time match; siteverify timeout, token length cap, hostname allow-list (CORS/public URLs), v3 expected-action check.
- `API.md` updated.

## 2026-11-15

### Store search tags + public short description

- `Vendor.search_tags` + migration; `lib/storeSearchTags.ts` normalizes comma tags.
- Create/update shop accept `search_tags`; public `/api/shops` and `/api/search` match tags (and Bangla/tagline/keywords). Public shop payloads never include owner identity.

### Footer Find It Fast — All stores link

- `lib/siteChrome.ts`: default nav includes **All stores** → `/stores`; `ensureFooterAllStoresQuickLink` adds it for existing DBs on chrome ensure.

### House store (super_admin owner) has no partner fee

- `routes/dashboardVendors.ts`: create/update forces `commission` + `0%` when the store owner is `super_admin`; partner stores still default to 3%.

### Authenticator 2FA optional for all staff

- `lib/totp.ts`: `TWO_FACTOR_REQUIRED_ROLES` is empty — no forced setup at login for admin/super_admin.
- `routes/dashboardAuth.ts`: `/2fa/disable` allowed for every staff role (password + code).
- Login only returns `TWO_FACTOR_REQUIRED` when the account already enabled 2FA. Profile enable/disable is the control.
- `API.md` / `AGENTS.md` policy updated.

### Multi-vendor store fees + store staff teams

- `prisma/schema.prisma` + migration `20261115120000_vendor_fees_members_settlements`: `Vendor` fee fields (`fee_plan`, `commission_percent`, `rent_amount`, `rent_period`), `VendorMember` (owner/helper, unique per user), `OrderVendorSettlement`; SQL backfills owner memberships.
- `lib/vendorAccess.ts`: `actorStoreIds` / `canAccessShop` / member caps — shops, products, orders, reviews, brands, bulk tools scope vendors by membership.
- `routes/dashboardVendors.ts`: fee PATCH (**super_admin** only); `GET/POST/DELETE …/members` + `GET /helper-candidates` (**moderator+**); create seeds owner member + default 3% commission.
- `lib/orderSettlements.ts` + `routes/customerOrders.ts`: on checkout, group product subtotals by store, snapshot `platform_fee` / `vendor_net` (shipping excluded).
- `routes/dashboardOrders.ts`: order detail returns `settlements[]` (vendors filtered to their shops).
- `prisma/seed.ts`: house store 0% commission; partner store 3%; owner membership rows.
- `API.md` / `AGENTS.md`: fee plan, team endpoints, settlement shape.

### Vendor cannot edit Niyenin / other-store products

- `routes/dashboardProducts.ts`: elevated create/update may set `vendor_id` to `null` (Niyenin platform catalog). Vendors still only get their own shop. Denied product access returns **403** `This product is not in your store` for vendors.
- `routes/dashboardVendors.ts`: denied store read/manage/design returns **403** `This is not your store` for vendors (was generic “Insufficient permissions” / customize-own-page copy).
- `prisma/seed.ts`: **Niyenin Gadgets** is owned by `super_admin`; the vendor account gets **Demo Partner Store** with a few SKUs. Most demo products stay on the house store so vendors no longer see Edit on Niyenin catalog rows.
- `API.md`: documents platform `vendor_id` and the vendor 403 message.

## 2026-11-14

### Staff authenticator 2FA (TOTP)

- `lib/totp.ts` + `otpauth`: generate/verify TOTP (±1 step), encrypt pending secret in short-lived setup/challenge JWTs, 8 hashed recovery codes via `secretBox`.
- `routes/dashboardAuth.ts`: login may return `TWO_FACTOR_SETUP_REQUIRED` / `TWO_FACTOR_REQUIRED` without a session; `POST /login/2fa`, `/2fa/setup`, `/2fa/confirm`, `/2fa/status`, `/2fa/disable`, `/2fa/recovery-codes`. Policy: required for `super_admin`/`admin`; optional for moderator/vendor once enabled.
- `lib/user.ts` `toPublicUser`: `two_factor_enabled`, `two_factor_required` (never secrets). Documented in `API.md` / `AGENTS.md`.

### Fuller country display names for overview geo

- `lib/geo.ts` `countryName`: falls back to `Intl.DisplayNames` so codes like BD / IN / CA always get readable names when missing from the static map.

### `.env.example` clarifies which file is live on Spaceship

- Header + backups section: `.env.example` is template only; live backup vars go in `.env.prod` / cPanel Node env UI; local uses `.env.dev` + `.env`.

### Monthly backup cron + super-admin inbox notify

- Default `BACKUP_CRON` → `0 3 1 * *` (1st of each month, 03:00 UTC); default retention → 400 days.
- `lib/notifications.ts` `notifySuperAdminsBackupCron`: only active `super_admin` users get “Monthly backup finished/failed” with link to `/settings/backups`.
- `backupScheduler.ts` notifies after each scheduled run; CLI `pnpm backup -- --notify` for system crontab.
- `.env.example`, `API.md`, dashboard Backups copy updated.

### Restore complete `.env.example`

- Rewrote emptied `backend-api/.env.example` with every env key from `lib/env.ts` + storage config: server, MySQL, JWT/role TTLs, CORS/app keys, Redis/rate caps, URLs, SSLCOMMERZ, SMTP/SMS/WhatsApp fallbacks, backups, and `STORAGE_DRIVER=local` with commented S3 block.

### Scheduled uploads + SQL ZIP backups (super_admin download)

- `lib/backup.ts` + `lib/backupScheduler.ts`: dated folders under `backups/<YYYY-MM-DD_HHmm>/` with `uploads-*.zip`, `database-*.sql.zip` (mysqldump or Prisma fallback), and `manifest.json`; retention prune via `BACKUP_RETENTION_DAYS`.
- `routes/dashboardBackups.ts` + `server.ts`: `GET/POST /api/dashboard/backups`, download `/:stamp/uploads|database` — `super_admin` only; downloads re-check active super_admin in the DB.
- `scripts/run-backup.ts` + `package.json` `backup` script for developers / system crontab; env knobs in `lib/env.ts` and `.env.example` (`BACKUP_ENABLED`, `BACKUP_CRON`, `BACKUP_RETENTION_DAYS`, `BACKUP_DIR`).
- Documented in `API.md` and `AGENTS.md`; `backups/` gitignored.

## 2026-11-13

### Local `.env.dev` / `.env` for Docker MySQL + `pnpm dev`

- Added gitignored `.env.dev` and matching `.env` (Prisma) pointed at `127.0.0.1:3306` / `retail_market` (root `docker-compose.db.yml`), `STORAGE_DRIVER=local`, empty API keys, shared `PROXY_IP_SECRET` / `REVALIDATE_SECRET` for the storefront.

## 2026-11-10

### Elevated staff sessions: 1h refresh (secure dashboard)

- `lib/env.ts`: default `JWT_STAFF_REFRESH_EXPIRES_IN` `2h` → `1h` for `super_admin` / `admin` / `moderator` (idle past ~1h without refresh → logout). Access stays `15m`.
- Customers keep ~1 year refresh; vendors keep 7d. Documented in `.env.example`, `lib/token.ts`, and `API.md` role session table.

## 2026-11-09

### Fix default storefront nav hrefs (no more `/category/…` 404s)

- `lib/siteChrome.ts` `DEFAULT_NAV_SEED`: footer find links use `/shop?category=…`; care links use real routes (`/account/orders`, `/contact`, `/faq`). Existing DB rows are unchanged — edit them in Dashboard → Site settings, or rely on the storefront normalizer/redirects.

## 2026-11-08

### Default site SEO title / description

- `routes/publicSiteSettings.ts` defaults: longer home `site_title` (30–60 char SEO range) and Bangladesh-focused description/keywords for Google + AI crawlers.

### Google Sign-In origin_mismatch deploy note

- Root `DEPLOY.md`: Authorized JavaScript origins checklist for production Google login (`www.niyenin.com` / `niyenin.com` / localhost). Fixes Error 400: origin_mismatch when the Console list only had local or preview hosts.

## 2026-11-07

### Privacy policy content page + Facebook data deletion

- `validators/contentPage.ts` / `lib/contentPages.ts`: new `privacy` page key (same section layout as terms) with Niyenin defaults for Meta App Review (Facebook Login, deletion rights).
- `routes/dashboardPages.ts` / `publicPages.ts` / `API.md` / `AGENTS.md`: `privacy` supported.
- `lib/facebookDataDeletion.ts` + `POST /api/auth/facebook/data-deletion`: Meta signed_request callback (no app keys); unlinks or soft-deletes Facebook customers and returns confirmation URL on `/privacy-policy`.
- `middleware/appKeys.ts` / global rate-limit exempt list updated for that callback.

## 2026-11-03

### Customer avatar_preset on profile PATCH

- `updateProfileSchema` / `updateMe`: optional allowlisted `avatar_preset` (clears `avatar_id`); `API.md` updated.

### Customer set/change password + has_password

- `POST /api/auth/me/password`: set password (social, no current) or change (requires current); keeps provider login; Zod `setPasswordSchema` + safe-input.
- `toPublicUser`: adds `has_password`.
- `API.md`: documents the endpoint.

### Dependency bumps + pnpm 12 workspace

- `package.json`: AWS SDK, multer, nodemailer, google-auth-library, zod, tsx patches; `geoip-lite` 1.4 → 2.0.3 (drops deprecated `rimraf`/`glob`/`inflight`); removed unused `allowScripts` (builds allowed via root `pnpm-workspace.yaml`); `packageManager` → `pnpm@12.15.0`.
- `package-lock.json`: refreshed for Spaceship npm install.
- Root `pnpm-workspace.yaml`: hosts overrides / allowBuilds / fetch retries (pnpm 12 no longer reads `package.json#pnpm`).

## 2026-11-02

### Footer sell nav seed: dashboard login only

- `src/lib/siteChrome.ts`: default `footer_sell` seed is a single **Dashboard Login** link (`dashboard`); removed Super Admin / Admin / Moderator login entries from the default chrome nav.

### Local MySQL-only Docker Compose

- Root `docker-compose.db.yml`: MySQL + phpMyAdmin only; reuses volume `retail_market_mysql_data` (same as `docker-compose.yml`) for WSL Ubuntu local-dev continuity.
- Root `package.json` `docker:db` and `README.md`: how to start DB-only while apps run via `pnpm dev`.

## 2026-10-31

### Lock `redis` for Spaceship npm install

- `package-lock.json`: include `redis` ^5.12.1 (and `@redis/*`) so cPanel **Run NPM Install** resolves the new cache/rate-limit dependency. `package.json` dependency order only.

## 2026-10-30

### Dual memory + Redis rate limits and public GET cache

- `src/lib/kvStore.ts` (new): shared store — in-memory when `REDIS_URL` is empty, Redis when set; falls back to memory if Redis fails.
- `src/lib/rateLimit.ts`: counters go through the store. Added `globalApiLimiter` (300/min), `orderPlaceLimiter`, `shippingQuoteLimiter`, `paymentRetryLimiter`.
- `src/server.ts`: init/close KV at boot; apply global limiter on `/api` (skips health + SSLCOMMERZ callbacks).
- `src/routes/customerOrders.ts` / `payments.ts`: order, shipping-quote, and payment-retry limits.
- `src/lib/responseCache.ts` (new) + public home / site-settings / categories / brands list: ~45 s JSON cache; `revalidateFrontend` clears matching keys. Category and home-hero writes also revalidate.
- `.env.example`, `API.md`, `AGENTS.md`, `SECURITY_AUDIT.md` (BE-12 partial), root `DEPLOY.md`: document `REDIS_URL`.
- Dependency: `redis` ^5.12.1.

### Product edit brand list and empty brand id

- `src/routes/dashboardProducts.ts`: empty `brand_id` / `vendor_id` from the form become null instead of failing validation with 400.
- `src/routes/dashboardBrands.ts`: the brands list no longer loads showcase banners (product edit and brand tables only need the logo). List errors return `BRANDS_LIST_FAILED` instead of a bare 500.

### Dropped legacy API host wpseemol.site

- Root `DEPLOY.md`: API / storefront / dashboard examples use `https://api.niyenin.com` and niyenin.com origins. Removed `https://niyenin-api.wpseemol.site`.

### Production domains on niyenin.com

- `.env.prod`: `PUBLIC_API_URL` / `NEXT_PUBLIC_API_URL` → `https://api.niyenin.com`, `FRONTEND_URL` → `https://www.niyenin.com`, and `CORS_ORIGINS` → `https://www.niyenin.com`, `https://niyenin.com`, and `https://dashboard.niyenin.com` (www and apex both allowed).

## 2026-10-25

### Super admin user delete

- `src/routes/dashboardUsers.ts`: `DELETE /api/dashboard/users/:id` soft-deletes a user, revokes their sessions, and soft-deletes their store. The signed-in super admin cannot delete their own account. A super admin row is locked during the delete so the last one cannot be removed. Email, username, and phone are released.
- `API.md`: the new delete row.

### Product update no longer crashes

- `src/routes/dashboardProducts.ts`: saving a product called `.partial()` on a schema that already checks variant counts. Zod 4 throws on that, and the API returned 500. The update schema is now a partial object with the same check applied afterwards. The public key and secret key were not the cause.

### Production database URL

- `.env.prod`: `DATABASE_URL` now uses `localhost` port `3306`. The password is URL-encoded. The old value pointed at `127.0.0.1` port `3307`, so `/api/health` could not open MySQL on the host.

### Separate dev and production env files, and a closed folder when Node is stopped

- `.env.dev`, `.env.prod`, `.env`: development values and production values are separate files. `src/lib/env.ts` loads `.env.dev`, or `.env.prod` when `NODE_ENV=production`. A value already set in cPanel wins. `.env` stays the development copy because Prisma reads that name.
- `index.html`, `.htaccess`: when Passenger is stopped, the site shows “The API is not running” and the host must not list the folder or send `.env` files, source, or other project files.
- `.env.example`, `AGENTS.md`, `DEPLOY.md`: the two file names and the offline page.

### API key gate

- `src/middleware/appKeys.ts`, `src/server.ts`, `src/lib/env.ts`: every `/api` route except `/api/health` and the SSLCOMMERZ callbacks requires `X-Public-Key` and `X-Api-Secret`. `/uploads` stays public so images load. Production refuses to start when either key is shorter than 32 bytes.
- `.env`, `.env.example`, `API.md`, `DEPLOY.md`, `AGENTS.md`: the key names. The secret stays on the server.

### Local env keeps development active

- `.env`: existing values stay uncommented for local development. Production `NODE_ENV`, `DATABASE_URL`, `CORS_ORIGINS`, API URL, storefront URL, and SSLCOMMERZ live mode are commented underneath.

### Live storefront and dashboard CORS

- `src/lib/env.ts`: allowed origins always include `https://niyenin-frontend.vercel.app` and `https://niyenin-dashboard.vercel.app`, plus the local app ports. Trailing slashes are removed so a browser origin still matches.
- `.env`, `.env.example`, `API.md`, `DEPLOY.md`: the same two origins.

### Dashboard origin

- `src/lib/env.ts`, `.env`, `.env.example`, `API.md`: CORS allows `http://localhost:4173`. The dashboard moved off 5173 because Windows reserves that port. `5173` stays allowed for older local setups.
- `AGENTS.md`: dashboard port is 4173.

## 2026-10-24

### npm install warnings and a dropped connection

- `package.json`: removed `@types/bcryptjs`. bcryptjs 3 already ships its own types, and that stub package is what printed the deprecation warning.
- `.npmrc`: retry a dropped download (`ECONNRESET`) up to 5 times.
- `package.json`: `allowScripts` lets the current npm run Prisma and esbuild install scripts. Without it, `npm install` skips them and `prisma generate` has no query engine.

### Plain production scripts

- `package.json`: removed the cPanel `postinstall` hook that broke a normal `npm install`. `build` is `prisma generate && tsc`. `start` is `node dist/server.js`. `typescript` and the `@types/*` packages are dependencies so a production install can still compile.
- `prisma/schema.prisma`: generator is the default client again.
- Removed `scripts/build.mjs`, `scripts/install-cpanel-client.mjs`, and `scripts/pack-cpanel.mjs`.
- `DEPLOY.md`, `AGENTS.md`.

### cPanel npm install finds the app folder

- `package.json`: `postinstall` and `build` locate the real application directory. cPanel runs npm inside `nodevenv/.../22/lib`, so `node scripts/install-cpanel-client.mjs` could not see the uploaded files.
- `scripts/install-cpanel-client.mjs`: copies the prebuilt Prisma Client into that virtualenv's `node_modules`.
- `geoip-lite` is pinned to `1.4.10`. `2.0.3` asks for Node 24, and this host is Node 22.

### cPanel zip when SSH is unavailable

- `prisma/schema.prisma`: generator `binaryTargets` includes the CloudLinux engines (`rhel-openssl-3.0.x`, `rhel-openssl-1.1.x`, `debian-openssl-3.0.x`) so a client generated on Windows can run on cPanel.
- `scripts/pack-cpanel.mjs`: `pnpm --filter backend-api pack:cpanel` compiles `dist`, copies the Linux Prisma client to `prisma/cpanel-client`, writes `prisma/cpanel-import.sql` (all migrations plus one super admin), and creates `niyenin-api.zip`.
- `scripts/install-cpanel-client.mjs`: `postinstall` copies that client into `node_modules/.prisma/client` only under cPanel (`nodevenv` / `alt-nodejs`, or `PRISMA_SKIP_POSTINSTALL_GENERATE`).
- `scripts/build.mjs`: on cPanel, copy the client and keep the shipped `dist` when `tsc` is not installed.
- `DEPLOY.md`, `AGENTS.md`, gitignores.

### cPanel build skips Prisma generate

- `package.json`: `build` runs `scripts/build.mjs`.
- `scripts/build.mjs`: on a normal Node binary this still runs `prisma generate` and `tsc`. Under cPanel `nodevenv` it only runs `tsc`, and it exits with SSH steps when `node_modules/.prisma/client` is missing. The Run JS script memory cap kills Prisma's schema WebAssembly engine (`prisma/build/index.js`, `__wbindgen_start`).
- `DEPLOY.md`: generate, migrate, and install (`npm install --include=dev`) over SSH. `tsc` is a devDependency, so a production `npm install` would omit it.
- `AGENTS.md`: build script note.

### Spaceship deploy and outbound limits

- `DEPLOY.md` (repo root): manual deploy of this API on Spaceship Web Hosting Supreme, and of the storefront and dashboard on Vercel. No CI pipeline.
- `src/server.ts`: Passenger startup (`listen('passenger')`), `trust proxy` 1, and security headers. `x-powered-by` is off.
- `src/lib/rateLimit.ts`: login, register, refresh, and social login limits, per network and per account. Client IP comes from `req.ip`, or from the storefront only when `PROXY_IP_SECRET` matches.
- `src/lib/verification.ts`: 5 email codes and 3 phone codes per hour, per account or destination. SMS and WhatsApp share the phone cap.
- `src/lib/outboundBudget.ts`: whole-process hourly caps (`SMS_MAX_PER_HOUR` 40, `EMAIL_MAX_PER_HOUR` 200, `WHATSAPP_MAX_PER_HOUR` 40). Dashboard test sends are also 8 per staff user per hour.
- `src/routes/dashboardProducts.ts`: a variable product cannot expand into more than 200 variants.
- `src/lib/userSession.ts` and `src/routes/publicAnalytics.ts`: session and visit IPs use the same client address helper.
- `.env.example`, `API.md`, `AGENTS.md`.

### Storefront login side image

- `prisma/schema.prisma` and `prisma/migrations/20261024150000_site_settings_login_image`: `site_settings.login_image_id` stores the photo for the storefront login and register screens.
- `src/lib/imageOptimize.ts`: preset `loginPanel` (960 × 1200, WebP).
- `src/routes/publicSiteSettings.ts` and `src/routes/dashboardSiteSettings.ts`: public settings include `login_image`. Super admin uploads it at `POST /api/dashboard/site-settings/login-image` (field `image`, max 1 MB, resized).
- `scripts/optimize-images.ts`: that photo uses the `loginPanel` preset.
- `API.md` documents the field, the upload, and the size rule.

### Shop pagination mode and catalog filters

- `prisma/schema.prisma` and `prisma/migrations/20261024140000_shop_pagination_mode`: `site_settings.shop_pagination_mode` is `pages` or `infinite` (default `pages`).
- `src/routes/publicSiteSettings.ts` and `src/routes/dashboardSiteSettings.ts`: public `shop.pagination_mode` and dashboard `shop_pagination_mode`.
- `src/validators/siteSettings.ts`: the mode is one of those two values.
- `src/routes/publicProducts.ts`: `GET /api/products` accepts `brands` (comma-separated slugs), `min_price`, and `max_price`, so the shop can page through a filtered catalog one page at a time.
- `API.md` documents the setting and the extra query fields.

### Wholesale orders require a verified customer

- `src/routes/customerOrders.ts`: `POST /api/customer/orders/bulk` now requires a customer token. The account email and phone must both be verified. The stored contact email and phone are those verified values, even if the body sends different ones. Shop checkout is unchanged.
- `API.md`: documents the 401 and the `EMAIL_NOT_VERIFIED` / `PHONE_NOT_VERIFIED` responses.

## 2026-10-23

### Wholesale bulk orders

- `prisma/schema.prisma` and `prisma/migrations/20261023170000_order_kind`: `orders.kind` is `retail` or `wholesale` (default `retail`).
- `src/validators/order.ts`: `bulkOrderSchema` allows 100 lines and quantity up to 5000. Shop checkout stays at 50 lines and quantity 99.
- `src/routes/customerOrders.ts`: `POST /api/customer/orders/bulk` uses the same pricing, stock, coupon, and shipping rules as shop checkout and stores `kind: wholesale`. Responses and the customer order list include `kind`.
- `src/routes/dashboardOrders.ts`: order JSON includes `kind`.
- `API.md` documents the bulk endpoint.

### S3-compatible media storage (MinIO, Cloudflare R2, AWS S3)

- `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` added. `multer`, `sharp`, and `@types/multer` were already present.
- `src/config/storage.config.ts`: `STORAGE_DRIVER` (`local` or `s3`) and the `S3_*` variables. `s3` refuses to start when the endpoint, region, bucket, keys, or public base URL is missing. `S3_FORCE_PATH_STYLE` defaults to true for MinIO. A Cloudflare R2 endpoint sets `medias.disk` to `r2`; other S3 endpoints use `s3`.
- `src/lib/storage/files.ts`: put, delete, read, and presign. Resized image bytes are streamed to the bucket. S3 mode does not write `uploads/`.
- Image finalizers (`product`, `category`, `review`, `avatar`, `shop`) and multer use memory storage when the driver is `s3`. New `medias` rows record the active disk. Public URLs for `s3`/`r2` rows use `S3_PUBLIC_BASE_URL`. Deletes remove the object and any leftover local file.
- Category ZIP export/import reads objects from the bucket (or this API's `/uploads/` path). Other hosts are still never fetched.
- `.env.example`, root `.env.production.example`, and `docker-compose.prod.yml` document the variables. `API.md` and `AGENTS.md` updated. `scripts/optimize-images.ts` still only rewrites `disk: public` files.

## 2026-10-22

### Production Docker stack

- `Dockerfile` and `docker-entrypoint.sh`: the process drops to user `nodejs` after fixing the uploads directory. Migrations still run on boot. The health check uses Node (`wget` is not in the image).
- `src/server.ts`: the API listens on `0.0.0.0` so the published Docker port accepts connections.
- Root `docker-compose.prod.yml` and `.env.production.example`: production secrets, CORS, `PUBLIC_API_URL`, and `FRONTEND_URL` come from one env file. MySQL and uploads use their own volumes and MySQL is not published on the host.

### Reject unsafe input and oversized ids before they reach the database

- `src/validators/productId.ts`: a non-numeric product id no longer throws inside Zod (cart resolve and wishlist were returning 500).
- `src/routes/dashboardUsers.ts`: user search `q` / `roles` go through the safe-input check; ids that do not fit a MySQL bigint return 400.
- `src/controllers/customerAddressController.ts`: address update and delete use `parseBigIntId`.
- `src/routes/dashboardVendors.ts`: shop list query and slug preview use Zod and reject script, PHP, and SQL-like text.
- `src/routes/dashboardProducts.ts`: product slug preview uses the same safe-input check as categories and brands.
- `src/routes/publicProducts.ts`: catalog `category` and `brand` filters reject unsafe text instead of ignoring it.
- `src/routes/customerOrders.ts`: a malformed coupon body returns 400, not a fake “invalid coupon”.

## 2026-10-16

### Harden phone OTP `via` (WhatsApp / SMS) against abuse

- `src/validators/customerAuth.ts`: `sendPhoneCodeSchema` is `.strict()`; `via` stays enum-only (`sms` | `whatsapp`).
- `src/controllers/customerAuthController.ts`: honour `via` only when that gateway is ready (or the shared local console fallback when neither is); pin `via` to the union before send.
- `src/lib/verification.ts`: coerce unknown `phoneDelivery` to `sms`.
- `src/routes/customerAuth.ts`: IP rate limits on verify send (20/h) and confirm (40/h).

### Fix phone OTP channel flags when only one gateway is configured

- `src/controllers/customerAuthController.ts`: `phone_channels` no longer marks WhatsApp (or SMS) available in development just because `NODE_ENV !== production`. Console fallback is only advertised when **neither** gateway is set up. Sending `via: "whatsapp"` while only SMS is live (or the reverse) now returns `503 *_UNAVAILABLE` instead of logging a fake send.

### WhatsApp OTP for phone verification

- `prisma/schema.prisma` + migration `20261016090000_whatsapp_gateway_providers`: table `whatsapp_gateway_providers` (Meta Cloud + Twilio WhatsApp), encrypted access token, phone number id, template name/language, Graph API version, optional button param.
- `src/lib/whatsappGateway.ts`, `src/validators/whatsappGateway.ts`, `src/routes/dashboardWhatsAppGateway.ts`: dashboard GET/PATCH/reveal/test under `/api/dashboard/site-settings/whatsapp-gateway` (mirrors SMS gateway).
- `src/lib/messaging.ts` + `src/lib/verification.ts`: `sendWhatsAppOtp`; phone send accepts `phoneDelivery: "sms" | "whatsapp"` (confirm still uses the `sms` verification channel).
- `src/validators/customerAuth.ts` + `src/controllers/customerAuthController.ts`: `via` on phone send; `phone_channels` on verification status; `NOT_ON_WHATSAPP` when Meta/Twilio say the number is not on WhatsApp.
- `src/lib/env.ts`: `WHATSAPP_*` env fallback. `API.md` updated.

## 2026-10-15

### Optional Bangla version for products

- `prisma/schema.prisma` + migration `20261015150000_product_bangla`: nullable `name_bn`, `short_description_bn`, `description_bn` on `products`.
- `src/routes/dashboardProducts.ts`: create / update accept the three fields (safe text; `description_bn` goes through the same HTML sanitizer as `description`); `""`/`null` clears.
- `src/lib/productCatalog.ts`: `toPublicProduct` returns the product Bangla fields plus `category.name_bn`, `brand.name_bn`, `vendor.shop_name_bn`.
- `src/routes/publicProducts.ts`: search `q` also matches Bangla product, brand and category names.
- `API.md`: documented the new fields.

### Optional Bangla name / description for stores
- `prisma/schema.prisma` + `prisma/migrations/20261015140000_store_bangla/`: new nullable `vendors.shop_name_bn` (VARCHAR 200) and `description_bn` (TEXT). The slug stays shared.
- `src/routes/dashboardVendors.ts`: create and update accept `shop_name_bn` (≤200) and `description_bn` (≤5000), safe-input checked, with `""`/`null` clearing them. Changes are recorded in the store history, and the shop object includes both fields.
- `src/routes/publicShops.ts`: the store list and store detail include `shop_name_bn` / `description_bn`. The store page `brands[]` include `name_bn`.
- `API.md`: documented the new fields.

### Optional Bangla name / description for brands
- `prisma/schema.prisma` + `prisma/migrations/20261015130000_brand_bangla/`: new nullable `brands.name_bn` (VARCHAR 120) and `description_bn` (VARCHAR 500). The slug stays shared.
- `src/validators/brand.ts`: `name_bn` (≤120) and `description_bn` (≤500) are optional and safe-input checked. `""` or `null` clears them.
- `src/routes/dashboardBrands.ts`: create and update save both fields, and the brand object includes them.
- `src/routes/publicBrands.ts`: the brand list and brand detail include `name_bn` / `description_bn`.
- `src/routes/publicProducts.ts`: brand facets include `label_bn`.
- `API.md`: documented the new fields.

### Optional Bangla name / description for categories
- `prisma/schema.prisma` + `prisma/migrations/20261015120000_category_bangla/`: new nullable `categories.name_bn` (VARCHAR 150) and `description_bn` (TEXT). The slug stays shared by both languages.
- `src/validators/category.ts`: `name_bn` (≤150) and `description_bn` (≤5000) are optional and safe-input checked. `""` or `null` clears them.
- `src/routes/dashboardCategories.ts`: create and update save both fields, and every category response includes them.
- `src/routes/publicCategories.ts`: `name_bn` on root and child categories.
- `src/routes/publicProducts.ts`: category facets include `label_bn`.
- `API.md`: documented the new fields.

### Image dimension rule on dashboard uploads
- `src/lib/imageOptimize.ts`: new `checkImageDimensions(buffer, preset)`.
  - It reads the size with sharp, after applying EXIF rotation.
  - Rejects images whose shape is more than 3% off the preset's (`IMAGE_WRONG_RATIO`) and images smaller than the preset (`IMAGE_TOO_SMALL`), with a message that gives the actual and required pixels.
  - Avatars, review photos and `homeGeneric` are exempt.
  - Also adds `formatRatio()`.
- Where the check runs: `optimizeStoredUpload`, `src/lib/categoryImage.ts` (`finalizeCategoryImageBuffer`) and `src/lib/productImage.ts`, all before resizing.
- Endpoints covered: products, categories, brands, stores (logo and banner), store/brand page media, SEO / site identity images, home hero and home blocks.
- Category ZIP import reports a bad image as a row warning, as before.
- `API.md`: new "Image dimensions" section with the preset table and error codes.

### Remove a category cover photo
- `src/routes/dashboardCategories.ts`: new `DELETE /:id/image` for elevated roles. It clears `image_id` and deletes the media row and file, so the category falls back to its icon. The update only applies if the current `image_id` still matches; otherwise it returns `409 CATEGORY_IMAGE_CHANGED`.
- `API.md`: documented the endpoint.

### Health check hardening
- `src/routes/health.ts`: same path and response shape (Docker `HEALTHCHECK` still works), but the DB ping is shared for 5 s across requests, times out after 3 s (→ `503 degraded`), and responses send `Cache-Control: no-store`. Stops a public endpoint from turning every poll into a DB query.
- `API.md`: corrected the documented response (`service: "backend"`, `database: "connected"`) and noted the cache / timeout.

### Security fixes (BE-01, BE-02, BE-03, BE-05, BE-24)
- `src/lib/coupons.ts` (new), `src/validators/order.ts`, `src/routes/customerOrders.ts`: checkout no longer accepts `discount_amount`; it takes `coupon_code` and computes the discount on the server (unknown code → `400 COUPON_INVALID`). New `POST /api/customer/orders/coupon` (rate limit 20 / 10 min per IP) lets the storefront preview a code.
- `src/lib/env.ts`, `.env.example`: production exits at startup unless `JWT_SECRET` and `SETTINGS_ENCRYPTION_KEY` are each 32+ bytes; the encryption key falls back to `JWT_SECRET` only in development. Existing deployments that never set `SETTINGS_ENCRYPTION_KEY` should set it to the current `JWT_SECRET` to keep stored provider secrets readable.
- `src/server.ts`: imports `express-async-errors` so rejected async handlers reach the error middleware instead of crashing Node; logs `unhandledRejection`.
- `src/utils/ids.ts` (new) `parseBigIntId` (1–19 digits, ≤ max BIGINT) used in `publicProducts.ts` (`GET /api/products/:idOrSlug`), the `parseId` helpers in `dashboardProducts.ts` / `dashboardCategories.ts` / `dashboardVendors.ts` / `dashboardBrands.ts`, and the `:id` routes in `dashboardSiteSettings.ts` and `dashboardNotifications.ts`.
- `package.json`: `sharp@^0.35.5`, added `express-async-errors`. Root `package.json` `pnpm.overrides` pins `proxy-addr >=2.0.8`, `qs >=6.16.0`, `sharp >=0.35.5`, `source-map-js >=1.2.2`, `shell-quote >=1.11.0`.
- `API.md`: documented `coupon_code`, `COUPON_INVALID`, the coupon endpoint, and the production secret requirement. `SECURITY_AUDIT.md` + root index updated.

### Security re-audit
- `SECURITY_AUDIT.md`: re-checked BE-01 – BE-23 against the code; all still open. Added BE-24 (`proxy-addr` / `qs` via Express) and BE-25 (`deepmerge-ts` via Prisma) from `pnpm audit`. Root `SECURITY_AUDIT.md` counts updated. No code changed.

### Category export / import with cover images
- `src/routes/dashboardCategoriesBulk.ts` (new, mounted inside `dashboardCategories.ts` before `/:id`): `GET /export?format=zip|csv` (ZIP = `categories.csv` + `images/<slug>.<ext>`; CSV = image URLs), `GET /import-template`, `POST /import` (multipart `file` .csv ≤2 MB or .zip ≤25 MB, `mode`, `dry_run` default true). Elevated roles only via `categoryBulkPermissions(role)`; the list response now includes `permissions`.
- `src/services/categoryImport.ts` (new): validates every row, resolves parents by handle (including rows in the same file, cascading missing parents, rejecting loops), rejects handles held by soft-deleted categories, writes rows in one transaction, then stores covers. Images come from the ZIP or from this API's own `/uploads/` URLs; other hosts are never fetched. Unchanged covers are skipped.
- `src/lib/categoryCsv.ts` (new): columns + header aliases, CSV / ZIP reader, image reference classification with path-traversal checks.
- `src/lib/zipArchive.ts` (new): minimal ZIP reader using `zlib.inflateRawSync` with `maxOutputLength` per entry (zip-bomb safe); rejects ZIP64, encrypted entries and unsafe paths.
- `src/lib/categoryImage.ts`: new `finalizeCategoryImageBuffer()` / `checkCategoryImageBuffer()`; the file-based finalize now delegates to the buffer one (same sniff → resize → post-resize size check).
- `src/lib/productCsv.ts`: extracted `decodeCsvText()` and exported `unguard()` for reuse.
- `src/validators/categoryBulk.ts` (new): export query, import options and per-column cell schemas (safe input on every string, icon must be in the catalog).
- `package.json`: added `fflate` (ZIP writing for exports).
- `API.md`: category export / import section and multipart cheat-sheet row.

### Product CSV export / import and bulk edit
- `src/routes/dashboardProductsBulk.ts` (new, mounted inside `dashboardProducts.ts` before `/:id`): `GET /export` (CSV, filters or `ids`, ≤5,000 rows), `GET /import-template`, `POST /import` (multipart `file`, `dry_run` preview by default, `mode` upsert/create/update), `POST /bulk` (status, category, brand, featured, price set/±%/±৳, compare-at, stock set/±, shipping fee) and `POST /bulk-delete` (soft delete). `productBulkPermissions(role)` holds the role matrix: super_admin/admin everything across stores; moderator export + bulk edit of status/category/brand/featured only; vendor export/import/bulk edit scoped to their own store; bulk delete super_admin/admin only. Denials are 403 `INSUFFICIENT_ROLE`.
- `src/services/productImport.ts` (new): validates every row, batch-looks-up handles, categories, brands, stores and SKUs, flags in-file duplicates, then previews or writes. New rows create a simple product + default variant in one transaction; updates touch only columns present in the file and keep the default variant in sync. Variable products only get non-variant fields. Repeated handles (Shopify variant / image rows) are skipped.
- `src/lib/productCsv.ts` (new): RFC 4180 parser, Shopify / WooCommerce header aliases, formula-injection guard on export (stripped again on import), UTF-8 / binary / HTML / PHP payload checks, size and row limits.
- `src/validators/productBulk.ts` (new): Zod schemas for bulk ids, changes, export query, import options and per-column CSV cells (all text through `withSafeInput`; description through the product HTML sanitizer).
- `src/routes/dashboardProducts.ts`: list response now includes `permissions` for the caller.
- `API.md`: documented the endpoints, role matrix, CSV columns, import rules and the `file` multipart field.

## 2026-10-08

### Dynamic shop price range
- `src/routes/publicProducts.ts`: new `GET /api/products/price-range?q=&category=&brands=a,b` → `{ min, max, count }` (Zod + safe-input, slug regex, ≤ 20 brands, wrapped in `asyncHandler`, registered before `/:idOrSlug`). Filter logic moved into a shared `catalogWhere()`; `facets.price` on `GET /api/products` is now scoped to the same `q` / `category` / `brand` filters instead of the whole catalog.
- `API.md`: documented the endpoint and the `facets.price` change.
- `SECURITY_AUDIT.md` (+ root index): logged BE-23, `cost_price` exposed by `toPublicProduct`.

### Security audit
- `SECURITY_AUDIT.md`: new findings tracker (BE-01 – BE-22) from `npm audit` + code review; rolled up in the root `SECURITY_AUDIT.md`. No code changed.
- `AGENTS.md`: points to the audit file.

## 2026-10-01

### Richer dashboard overview analytics

- `src/routes/dashboardOverview.ts`: `GET /api/dashboard/overview` accepts `?range=7|30|90` and now returns KPIs with previous-period change (revenue, orders, AOV, visitors, page views, conversion, new customers), a daily timeseries, orders by status, payment methods, devices, top pages / referrers / products, sales by category, catalog status, low-stock products, recent orders and every visitor country (for the world map). Existing `stats` keys kept.
- `src/validators/overview.ts`: Zod schema for `range`.
- `API.md`: documented the new response.

### FAQ & Terms content pages

- `prisma/schema.prisma` + migration `20261001120000_content_pages`: new `ContentPage` model (`content_pages`, one row per `page_key`, JSON `content`, SEO fields, publish / noindex flags).
- `src/validators/contentPage.ts`: Zod schemas for FAQ (hero, layout, categories → items, help box) and Terms (hero, effective date, intro, sections, help box); unique slug ids, safe-input on every string.
- `src/lib/contentPages.ts`: built-in default FAQ and Terms copy (served while no row exists), `toContentPage()` / `toPublicContentPage()` (hides disabled items).
- `src/routes/publicPages.ts`: `GET /api/pages/:key` (404 when unpublished).
- `src/routes/dashboardPages.ts`: `GET` / `PATCH` / `DELETE` (reset to default) `/api/dashboard/pages/:key` for super_admin + admin; history logged, frontend revalidated with `pages` / `page:<key>` tags.
- `src/server.ts`: mounted both routers. `API.md`: documented the endpoints.

### SEO overhaul + brand / store showcase pages
- `prisma/schema.prisma` + migration `20261001100000_showcase_seo`: `Vendor` and `Brand` gain `tagline`, `accent_color`, `seo_title`, `seo_description`, `seo_keywords`, `noindex`, `og_image_id`, `showcase` (JSON). `Brand` also gets `vendor_id` (linked store) and `banner_id`. `SiteSettings` gets `seo_title_template`, `seo_noindex_site`, `google_site_verification`, `bing_site_verification`, `seo_pages` (JSON). New media collections for share images and brand banners.
- New `src/validators/showcase.ts` (hero style, ordered sections, about, contact, social with per-network host checks, policies, announcement; safe-input on every string) and `src/validators/seo.ts`. `src/validators/brand.ts`: `mine` list filter + owner body. `src/validators/siteSettings.ts`: SEO keys no longer accepted on the general settings PATCH.
- New `src/lib/showcase.ts` (defaults, normalising stored JSON, public payload), `src/lib/showcaseMedia.ts` (share image / banner finalize — magic-byte check, always resized, size re-checked after resize), `src/lib/revalidate.ts` (fire-and-forget `POST {FRONTEND_URL}/api/revalidate` with `x-revalidate-secret` so storefront caches refresh right after an edit). `src/lib/env.ts` + `.env.example`: `REVALIDATE_SECRET`. `src/lib/imageOptimize.ts` / `src/lib/shopImage.ts`: banner and share-image presets.
- `src/routes/dashboardVendors.ts`: `GET/PATCH /:idOrSlug/showcase`, `POST/DELETE /:idOrSlug/og-image`. Admin may override any store's page design (logged as an override) but can no longer create stores, delete them, or edit store settings; delete stays super_admin-only. The showcase GET now also returns `shop_name`, `logo`, `banner`.
- `src/routes/dashboardBrands.ts`: `PATCH /:id/owner` (super_admin/admin link a brand to one store), `GET/PATCH /:id/showcase`, `POST/DELETE /:id/banner`, `POST/DELETE /:id/og-image`, `?mine=1` vendor list, `permissions { manage, assign_owner, showcase }` on detail. The linked vendor edits the page only, never name/slug/active.
- New `src/routes/dashboardSeo.ts` (`/api/dashboard/seo`, super_admin + admin): title template, per-page defaults, OG/Twitter, verification codes, site-wide noindex, share image.
- New public routes: `src/routes/publicBrands.ts` (`/api/brands`, `/api/brands/:slug` with products, featured, linked store, reviews), `src/routes/publicSitemap.ts` (sitemap entries for stores, brands, products, categories). `src/routes/publicShops.ts`: showcase payload, linked brands, review summary, `sort`. `src/routes/publicSiteSettings.ts`: nested `seo` block. `src/server.ts` mounts the new routers.
- `API.md`: all of the above, including multipart field names, limits and the role matrix.
- Verified with role smoke tests over HTTP: vendors get 403 on unlinked brands, brand linking and global SEO; admin can override a store design but gets 403 on store create/delete.

### Buyers can edit and delete their own review
- `src/routes/productReviews.ts`: new `PATCH /:reviewId` (multipart; `keep_images` + new `images`, max 4 total) and `DELETE /:reviewId` (hard delete + photo files). Ownership = the checkout email/phone or the signed-in account matches the review (`REVIEW_NOT_OWNER` 403 otherwise); rate limit `REVIEW_MANAGE` 20 / hour. Edits keep staff decisions (hidden / rejected) and go back to `pending` only when `REVIEWS_REQUIRE_APPROVAL=true`.
- `check-eligibility` now returns the caller's own review (with `status`) when `reason` is `already_reviewed`, and signed-in requests no longer need an email or phone (eligibility, submit, edit and delete all match the account).
- Photo finalize / media-row creation moved into shared helpers in the router; `src/lib/productReviews.ts` gains `findOwnReview()`, `toOwnReview()` and `removeReviewMediaFiles()` (also used by the dashboard delete).
- `src/validators/productReview.ts`: contact is optional at schema level (routes enforce "contact or signed in"); new `updateOwnReviewSchema`, `reviewIdParamSchema`.
- `API.md` updated.

### Full reviewer names
- `src/lib/productReviews.ts`: `publicAuthorName()` now returns the trimmed full name instead of "First L.", so public reviews, the JSON-LD author and the eligibility `authorName` carry the full name. `API.md` updated.

### Review name auto-fill
- `src/routes/productReviews.ts`: `POST /check-eligibility` also returns `authorName` (the shortened public name from the order, e.g. "Rahim K.", never the full name); `POST /` accepts an optional `author_name` override.
- `src/validators/productReview.ts`: `author_name` (2–80, safe input). `API.md` updated.

### Purchase-verified product reviews
- `prisma/schema.prisma` + migration `20261001030000_product_reviews`: new `ProductReview` model (`product_reviews` table) with statuses `pending | approved | hidden | rejected`, flag fields, moderator tracking, vendor reply, unique `(order_id, product_id)`; new `review_images` media collection. The legacy `Review` model is untouched.
- `src/lib/productReviews.ts`: eligibility lookup (order matched by email OR phone or logged-in user, `delivered` + `paid`, contains the product, not reviewed yet), public author name ("Rahim K."), summary with average and 1–5 breakdown, public/dashboard serializers (vendors see masked contact details).
- `src/routes/productReviews.ts` (mounted at `/api/products/:idOrSlug/reviews`): `GET /` approved reviews + summary, `POST /check-eligibility`, `POST /` multipart submit (403 `REVIEW_NOT_ELIGIBLE`, 409 `REVIEW_ALREADY_SUBMITTED`).
- `src/routes/dashboardReviews.ts` (mounted at `/api/dashboard/reviews`): list with status counts, `PATCH /:id/status`, `PATCH /:id/flag`, `PATCH /:id/reply`, `DELETE /:id`. Role rules: admins do everything; moderators approve/hide/flag but cannot reject or delete; vendors see only their shop's reviews, can hide/show and reply, and cannot re-show a review hidden by staff.
- `src/lib/reviewImage.ts`, `src/middleware/upload.ts` (`reviewImageUpload`), `src/lib/imageOptimize.ts` (`review` preset): up to 4 photos × 2 MB, magic-byte check, always resized to WebP (max 1200px) with a size re-check.
- `src/lib/rateLimit.ts`: small in-memory per-IP limiter (eligibility 10 / 10 min, submit 5 / hour).
- `src/validators/productReview.ts`: Zod schemas with safe-input guards for every string.
- `src/lib/env.ts`, `.env.example`: `REVIEWS_REQUIRE_APPROVAL` (default `false` = verified reviews go live immediately).
- `src/routes/publicProducts.ts`: exports `activeProductScope`; `src/server.ts`: mounts both routers.
- `API.md`: new "Product reviews" and "Dashboard reviews" sections.

### Renamed folder `backend/` → `backend-api/`
- Package name is now `backend-api` (`package.json`).
- Updated `pnpm-workspace.yaml`, root `package.json` (`--prefix backend-api`), `Dockerfile`, root `docker-compose.yml` (dockerfile, env_file, uploads volume), `.env.example`, `src/lib/env.ts`, `scripts/extract-category-icons.mjs`, `README.md`, `GEMINI.md`, `.cursor/rules/*`.
- Kept on purpose: compose service name `backend` (used by `INTERNAL_API_URL`), root script names `dev:backend` / `build:backend`, `service: "backend"` in the health response.
- Added `AGENTS.md` and this `CHANGELOG.md`.

### Order deletion
- `src/routes/dashboardOrders.ts`: `DELETE /api/dashboard/orders/:id` and `POST /api/dashboard/orders/bulk-delete`.
  - Roles: `super_admin`, `admin` only (`requireOrderDeleter`).
  - Only orders with status `pending`/`cancelled` and payment not `paid`/`partially_refunded`/`refunded` can be deleted (`deleteBlockReason()`).
  - Single delete returns 409 `ORDER_NOT_DELETABLE` or `ORDER_CHANGED`; bulk returns `{ message, deleted, skipped }`.
  - `deleteMany` is guarded by status + payment_status; items, addresses and payments cascade.
- `src/validators/order.ts`: shared `orderIdList`, new `bulkOrderDeleteSchema`.
- `API.md`: documented both endpoints.

### Order management API
- Migration `20261001020000_order_fulfilment`: `payment_channel`, courier, tracking number, `shipped_at`, `delivered_at` (with backfill).
- `src/routes/dashboardOrders.ts`: list with search / filters / status counts, CSV export, status change, bulk status, tracking update.
- CSV export prints Bangladeshi phones as `01XXXXXXXXX` (strips `+880`).
- `src/lib/sslcommerz.ts`: records the payment channel when a payment settles.
- `src/server.ts`: CORS `exposedHeaders: ["Content-Disposition", "X-Total-Rows"]`.
- `API.md`: documented the orders endpoints.

### SSLCommerz fix
- Fixed `is_live` handling so sandbox/live credentials hit the right host.
- Gateway test endpoint returns `PAYMENT_MODE_MISMATCH` when the store id does not match the selected mode.

### Image optimisation
- `scripts/optimize-images.ts` (`images:optimize`): resizes/re-encodes stored media, keeps the originals, optional `--prune-orphans`.

### Cart
- Migration `20261001000000_cart_item_selected`: `selected` flag on cart items.
- `src/routes/customerCart.ts`, `src/lib/cart.ts`, `src/validators/cart.ts`: DB cart for logged-in users and merge of the guest cookie cart on login (existing product → quantity increased).

## Earlier

- Shop catalog setting `shop_products_per_page` (default 12) exposed to the storefront and editable from the dashboard.
- Base platform: users/sessions, media, catalog (products, variants, brands, categories), vendors/stores, site settings & history, home blocks, social login, SMS/email providers, shipping fees, payment gateways.

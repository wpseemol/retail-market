# backend-api — agent guide

Express + Prisma 6 + MySQL REST API for the Niyenin retail market. Serves the
storefront (`frontend/`, port 3000) and the admin dashboard (`dashboard/`, port 4173).

- **Port:** 8001 (`PORT` in `backend-api/.env`). Current production is a Spaceship Node.js app (Passenger, startup file `dist/server.js`); steps are in [`../DEPLOY.md`](../DEPLOY.md). `docker-compose.prod.yml` stays for a later VPS.
- **Package name:** `backend-api` (pnpm workspace member)
- **Public API reference:** [`API.md`](./API.md) — update it whenever an endpoint changes.
- **Change log:** [`CHANGELOG.md`](./CHANGELOG.md) — append every change you make here.
- **Security audit:** [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md) — mark items `Fixed YYYY-MM-DD` when resolved and update the root [`../SECURITY_AUDIT.md`](../SECURITY_AUDIT.md) counts.

## Scripts

Run from `backend-api/` (or `pnpm --filter backend-api <script>` from the root):

| Script | What it does |
| --- | --- |
| `dev` | `tsx watch src/server.ts` |
| `build` | `prisma generate && tsc` |
| `start` | `node dist/server.js` |
| `type-check` | `tsc --noEmit` |
| `db:generate` | `prisma generate` (stop the dev server first on Windows — the query engine DLL is locked) |
| `db:migrate` / `db:push` / `db:seed` / `db:studio` | Prisma helpers |
| `images:optimize` | `scripts/optimize-images.ts` — re-encodes stored media, keeps originals, `--prune-orphans` optional |
| `backup` | `scripts/run-backup.ts` — writes `backups/<stamp>/uploads-*.zip` + `database-*.sql.zip` (also used from system crontab) |
| `auth:dev` | `scripts/dev-auth.ts` — local-only: `captcha|2fa|all off|on` + `status` (sets `DEV_BYPASS_*` + DB reCAPTCHA; refuses production) |

## Folder structure

```
backend-api/
├── prisma/
│   ├── schema.prisma
│   └── migrations/<timestamp>_<name>/migration.sql
├── scripts/optimize-images.ts
├── scripts/run-backup.ts    # CLI / crontab entry for dated ZIP + SQL backups
├── uploads/                 # local driver only (gitignored). Empty when STORAGE_DRIVER=s3
├── backups/                 # gitignored dated folders: uploads-*.zip + database-*.sql.zip
└── src/
    ├── config/storage.config.ts  # STORAGE_DRIVER + S3_* validation
    ├── server.ts            # express app, cors, route mounting
    ├── routes/              # public*, customer*, dashboard*, payments, health
    ├── controllers/
    ├── services/
    ├── middleware/          # auth (Bearer), requireRoles, upload (multer)
    ├── validators/          # Zod schemas per domain (order.ts, cart.ts, ...)
    ├── lib/                 # env, prisma, backup + backupScheduler, cart, sslcommerz, image helpers, productReviews,
    │                        # reviewImage, rateLimit + kvStore (memory or Redis via REDIS_URL),
    │                        # responseCache (short public GET JSON), showcase (store/brand page
    │                        # JSON), showcaseMedia (banner / share image finalize), revalidate,
    │                        # contentPages (FAQ / Terms defaults + public shaping),
    │                        # productCsv (product CSV parse / export, header aliases, limits),
    │                        # categoryCsv (category CSV / ZIP import file, image refs),
    │                        # zipArchive (size-capped ZIP reader for imports),
    │                        # smsGateway + whatsappGateway (OTP delivery, encrypted credentials),
│                        # totp.ts (staff authenticator TOTP + recovery codes + setup/challenge JWTs),
│                        # secretBox.ts (SETTINGS_ENCRYPTION_KEY),
│                        # vendorAccess.ts (store membership / actorStoreIds),
│                        # orderSettlements.ts (per-store platform_fee / vendor_net on checkout),
│                        # storage/files.ts (local disk or S3/MinIO/R2 put, delete, read, presign)
    ├── utils/
    └── data/
```

## Conventions

- **Validation:** every mutating/list route parses body and query with a Zod schema from `src/validators/`. Wrap user strings with `withSafeInput` / `findUnsafeInputReason` (SQL, PHP, JS, HTML payloads are rejected).
- **Async handlers & ids:** `express-async-errors` (imported in `server.ts`) forwards rejected async handlers to the error middleware; `asyncHandler` is still fine to use. Parse numeric route ids with `parseBigIntId` from `src/utils/ids.ts` (never raw `BigInt(req.params.id)` — oversized ids make Prisma throw).
- **Secrets:** with `NODE_ENV=production` the API refuses to start unless `JWT_SECRET` and `SETTINGS_ENCRYPTION_KEY` are each 32+ bytes.
- **Pricing:** discounts come only from `coupon_code` via `src/lib/coupons.ts`; never accept a client-sent amount.
- **Errors:** respond `{ message, code?, errors? }`. Use 409 with a stable `code` for state conflicts (e.g. `ORDER_NOT_DELETABLE`, `ORDER_CHANGED`).
- **Auth:** protected routes require `Authorization: Bearer <token>`. Dashboard catalog mutations require `super_admin | admin | moderator`; order deletion is `super_admin | admin` only. Product list/mutations for `vendor` are scoped via `VendorMember` (`lib/vendorAccess.ts` `actorStoreIds`); `vendor_id` null is the Niyenin platform catalog (elevated only). Vendor 403 copy: `This product is not in your store` / `This is not your store`.
- **Store fees & teams:** each `Vendor` has `fee_plan` (`commission`|`rent`|`both`) + optional percent/rent fields — only **super_admin** mutates fees. Teams: `VendorMember` with 1 owner + up to 2 helpers; moderator/admin/super_admin assign helpers; only super_admin changes owner (`user_id` + owner member). Checkout writes `OrderVendorSettlement` snapshots (`lib/orderSettlements.ts`); rent is not deducted per order yet (no payouts).
- **Become a seller:** customers apply via `/api/seller-applications` (verified email+phone, shop draft, KYC images under `seller_kyc`, fee terms). Admin/super_admin review at `/api/dashboard/seller-applications` (staff checklist in `lib/sellerApplication.ts`). Approve creates Vendor + owner membership and promotes role. KYC mode in `KycSettings` (`staff` default; optional `paid_api` stub via Settings → KYC).
- **Super admin verify-without-OTP:** `POST /api/dashboard/users` (create, email/phone pre-verified) and `POST /api/dashboard/users/:id/verify` need `reauth` proof from `lib/superAdminReauth.ts` — authenticator/recovery code if the acting super admin has 2FA on, else their login password. Failures are 403 (never 401).
- **Staff TOTP 2FA:** `User.two_factor_*` + `lib/totp.ts` (`otpauth`). Optional for every staff role — enable/disable from Profile. Login only challenges when already enabled (`TWO_FACTOR_REQUIRED`); `TWO_FACTOR_REQUIRED_ROLES` is empty (no forced setup). Encrypt secrets with `secretBox`; recovery codes are hashed then encrypted. Local: `pnpm auth:dev 2fa off` sets `DEV_BYPASS_2FA` (skip login challenge; does not wipe enrollment; ignored in production).
- **CSRF + reCAPTCHA:** `GET /api/csrf` issues a signed token + `rm_csrf` cookie; `requireCsrf` on customer login/register and dashboard password login. Google reCAPTCHA credentials live in `RecaptchaSettings` (super_admin Settings → reCAPTCHA); default version **v2**, switchable to **v3**. Public `GET /api/auth/captcha-config`; verify with `lib/recaptcha.ts` when enabled. Local: `pnpm auth:dev captcha off` sets `DEV_BYPASS_RECAPTCHA` + disables DB flag (`all off` for both).
- **Reviews:** `ProductReview` (`product_reviews`) is the purchase-verified review model; the older `Review` model is unused legacy. Review eligibility = a `delivered` + `paid` order matching the email/phone/user that contains the product. Vendors are scoped to their own shop's products.
- **Showcase & SEO:** store (`Vendor`) and brand pages store their design in the `showcase` JSON column — always read it through `normalizeShowcase()` in `src/lib/showcase.ts`. Global SEO lives on `SiteSettings` and is edited only via `/api/dashboard/seo` (super_admin + admin). A brand's `vendor_id` (set by super_admin/admin) lets that store's vendor edit the brand page, never its name/slug/active state. Admins may override any store's page design but cannot create, delete or re-configure stores.
- **Content pages (FAQ, Terms, Privacy):** one `ContentPage` row per `page_key` with JSON `content`, validated per key by `contentSchemaByKey` in `src/validators/contentPage.ts`. No row = built-in defaults from `src/lib/contentPages.ts`; `DELETE /api/dashboard/pages/:key` resets by removing the row. Editing is super_admin + admin. Add a new page by extending `CONTENT_PAGE_KEYS`, its schema, and its defaults. Default copy must pass `withSafeInput` (avoid phrases like "delete from" or "select … from"). Storefront paths: `/faq`, `/terms`, `/privacy-policy` (`privacy` key). Meta App Review data-deletion callback: `POST /api/auth/facebook/data-deletion` (no app keys).
- **Store chat (customer ↔ store):** `StoreChat` / `StoreChatMessage`, REST in `routes/storeChat.ts` (`/api/chat`), real time in `lib/chatSocket.ts` (`/ws/chat`, `ws` library attached to the HTTP server in `server.ts`). Messages are always written over REST; the socket only pushes events and tracks presence (in memory — single process). Sockets authenticate with a 60 s ticket from `POST /api/chat/ws-ticket` (session tokens are httpOnly in the storefront). `as=customer|store` selects the side; store side needs a `VendorMember` / owner, or the `moderator` role for platform chats; `super_admin` / `admin` oversee **every** chat (`ChatScope.kind = "all"`, `member: false` → no mark-read, events via `chatRecipientIds`, never counted for presence). Routing: `product_id` → the product's store (moderators if it has none); no product → `vendor_id` NULL "support" chat for moderators (presence key `"0"`, `PLATFORM_CHAT_ID`). Hosts without WebSocket support fall back to polling + `POST /api/chat/heartbeat`.
- **Website support messages:** `StoreChatMessage.staff` marks replies written as the platform (any reply in a support chat, or a super admin / admin answering a store chat without being on its team — `routes/storeChat.ts`). `POST /api/chat/direct` (super_admin / admin) lets staff write first to a shopper or store owner through their support chat; store owners read it with `as=customer`, and `emitToChatCustomer` (`lib/chatSocket.ts`) delivers support-chat events to every socket of the shopper, including a dashboard one. Never send a staff reply as if it were the store's.
- **Chat product cards:** `StoreChatMessage.product_id` makes a message show a product card (`messageInclude` / `toPublicChatMessage` → `product`). Starting from a product attaches it to the shopper's first message about it; shoppers attach another product with `POST …/messages { body, product_id }` (store chats: only that store's products). Never store product links as message text.
- **Chat retention & backup:** a deleted chat is **closed** (`StoreChat.closed`, cleared by the next message; only admins / super admins can open it, the store team and moderators get 404 and drop it from lists via `scopeWhere`) (`closed` / `closed_at` in `toPublicChat`, `409 CHAT_CLOSED` on store replies, live `closed` socket event); shoppers delete a chat with `DELETE /api/chat/conversations/:id` → `customer_deleted_at` (a cut-off: hidden until something newer arrives, never shows older messages; staff keep everything). `ChatSettings.retention_months` (null / 1 / 2 / 3 / 6) drives `lib/chatRetention.ts` (boot + every 6 h) which removes **closed** chats that long after `customer_deleted_at` (chats nobody deleted are kept); `routes/dashboardChatData.ts`: admin + super_admin read the overview and stream a JSON / CSV export (name, role, email, phone), only super_admin changes the setting or purges.
- **Support (live chat + tickets):** `SupportTicket` / `SupportMessage` / `SupportSettings`. Customers and vendors use `routes/support.ts` (`/api/support`); staff use `routes/dashboardSupport.ts` (`/api/dashboard/support`). Tiers: moderator 1, admin 2, super_admin 3 (final appeal). Moderators and admins see **only their own tier** (`staffTicketScope` / `staffCanActOn` in `lib/support.ts`): vendors/customers reach a moderator first, an admin only after a moderator escalates. The super admin **sees every tier** read-only (reading never clears another tier's unread flag; his badge uses `staffOwnTierScope`) and replies to a lower tier only by stepping in (`permissions.stepping_in`, internal "stepped in" note, no assignment takeover, cannot escalate); escalation raises `tier` by one and clears the assignee. Requester responses go through `toPublicTicket(..., { staff: false })` / `toPublicMessage` so internal notes, tiers and staff roles never leak. Live chat has no sockets (Passenger): clients poll `GET /tickets/:id?after=<messageId>`. Category lists per role live in `SUPPORT_CATEGORIES_BY_ROLE` (mirrored in dashboard + storefront). Contact channels (email / phone / WhatsApp) come from `SupportSettings`, edited by super_admin + admin.
- **Product bulk tools:** export / import / bulk edit / bulk delete live in `routes/dashboardProductsBulk.ts` (mounted inside `dashboardProducts.ts` before `/:id`) with the import logic in `services/productImport.ts`. The role matrix is `productBulkPermissions(role)` — the list endpoint returns it as `permissions`, so change it there rather than adding role checks in the UI. Imports are dry-run by default; keep `lib/productCsv.ts` limits in sync with `dashboard/src/lib/validators/productBulk.ts`.
- **Category export / import:** `routes/dashboardCategoriesBulk.ts` + `services/categoryImport.ts`, elevated roles only (`categoryBulkPermissions`). ZIP exports carry covers under `images/`; imports read images from the ZIP or this API's own `/uploads/` URLs only — never fetch other hosts. Read uploaded ZIPs with `lib/zipArchive.ts` (per-entry output cap), not an unbounded unzip. Images go through `finalizeCategoryImageBuffer`. Keep limits in sync with `dashboard/src/lib/validators/categoryBulk.ts`.
- **Bangla content:** `Category` (`name_bn`, `description_bn`), `Brand` (`name_bn`, `description_bn`), `Vendor` (`shop_name_bn`, `description_bn`) and `Product` (`name_bn`, `short_description_bn`, `description_bn` — sanitized HTML like `description`) have optional nullable Bangla copy. The slug is shared, so never add a `slug_bn`. Validate with `withSafeInput`, turn `""` into `null`, and return the fields on both dashboard and public responses; the storefront falls back to English.
- **Storefront cache:** after any write that changes public pages, call `revalidateFrontend([...tags])` from `src/lib/revalidate.ts` (needs `REVALIDATE_SECRET` + `FRONTEND_URL`; silently skipped when unset). Tags: `stores`, `store:<slug>`, `brands`, `brand:<slug>`, `reviews`, `site-settings`, `pages`, `page:<key>`.
- **Uploads:** sniff MIME by magic bytes, enforce multer size limit, check dimensions with `checkImageDimensions(buffer, preset)`, always resize with sharp, re-check size after resize, sanitize original filenames. `STORAGE_DRIVER=s3` keeps the multer file in memory and streams the resized buffer to object storage (`src/lib/storage/files.ts`); `medias.disk` is `s3` or `r2`. `local` still writes `uploads/` and uses `disk: public`.
  - The dimension rule: shape within 3% of the preset and at least the preset size. Exempt: avatars, reviews, `homeGeneric`.
  - Keep `IMAGE_PRESETS` in sync with `dashboard/src/lib/imagePresets.ts`. Document field names and limits in `API.md`.
- **Migrations:** add a new folder under `prisma/migrations/` (never edit an applied one). Backfill data in the same SQL when adding non-null columns.
- **Concurrency:** guard state-changing writes with the expected current state in the `where` clause (`updateMany` / `deleteMany`) and return 409 when nothing matched.
- **CORS:** custom response headers the dashboard reads (`Content-Disposition`, `X-Total-Rows`) must be listed in `exposedHeaders` in `server.ts`.
- **App keys:** `requireAppKeys` blocks every `/api` route except `GET /api/health` and the SSLCOMMERZ success, fail, cancel, and IPN callbacks. Callers send `X-Public-Key` and `X-Api-Secret`. `/uploads` stays public. Production will not start unless both keys are at least 32 bytes.
- **Sessions:** every access token carries `sid`; `requireAuth` rejects revoked sessions (`401 SESSION_REVOKED`). Use `revokeUserSessions(userId, req.auth.sessionId)` after any credential change (password, 2FA) and `revokeSession` for logout. Customer refresh tokens do not rotate (the storefront can't always persist a new one); staff tokens do. Login-style limiters must key on the same body field the handler reads.
- **Rate limits & cache:** `src/lib/kvStore.ts` is memory when `REDIS_URL` is empty (Spaceship), Redis when set. `rateLimit` and `cacheJsonGet` both use it. Global `/api` limit skips health + SSLCOMMERZ callbacks. Public storefront GETs cache ~90 s (catalog/home), ~20 s (search/price-range), ~120 s (content pages); keys include route params + query. Writes skip `null`, error-only envelopes, and bodies over ~1.5 MB. `revalidateFrontend` clears matching prefixes (products, shops, pages, home, brands, categories). Optional Redis in `docker-compose.db.yml` / `docker-compose.yml`.
- **Env files:** `.env.dev` locally, `.env.prod` when `NODE_ENV=production`. `.env` stays a copy of `.env.dev` because Prisma reads that name. `index.html` and `.htaccess` are what the host serves when Passenger is stopped, so the folder listing and the env files are not public.
- **cPanel / npm:** Spaceship has npm only. Keep `package-lock.json` committed; `allowScripts` in `package.json` must list `prisma`, `@prisma/client`, `@prisma/engines`, and `esbuild` or Passenger installs skip engine downloads. Do not `npm audit fix --force` (Prisma 7). Local monorepo still uses root pnpm.
- **Backups:** `lib/backup.ts` writes dated folders under `BACKUP_DIR` (`uploads-*.zip` + `database-*.sql.zip`). Prefer `mysqldump` on PATH; Prisma dumps as fallback. Default cron is monthly (`0 3 1 * *` UTC) when `BACKUP_ENABLED=true`; scheduled runs call `notifySuperAdminsBackupCron` (super_admin inbox only). Super-admin list/download/run: `/api/dashboard/backups` — downloads re-verify `super_admin` from the DB. Manual `POST /run` does not notify. Crontab: `pnpm backup -- --notify`.

## Workspace rules

See `../.cursor/rules/`:
- `form-upload-security.mdc` — forms, Zod, safe input, uploads, resize
- `confirm-destructive-actions.mdc` — destructive actions need a confirm step in the UI
- `changelog-tracking.mdc` — log every change in this app's `CHANGELOG.md`

## Docker

`backend-api/Dockerfile`; the compose service is still named `backend` because the
frontend uses `INTERNAL_API_URL=http://backend:8001`.

**Local deps** (`pnpm docker:db` / `pnpm docker:dev` → `docker-compose.db.yml`): MySQL, phpMyAdmin, **Mailpit** (SMTP `127.0.0.1:1025`, UI `:8025`), and an **SMS catcher** (BulkSMSBD-shaped `SMS_API_URL=http://127.0.0.1:8026/api/smsapi`, inbox `:8026`). Dev `.env` should point `SMTP_*` / `SMS_*` there so email and phone OTPs show in the UIs instead of only the API console. WhatsApp stays console unless a real gateway is configured.

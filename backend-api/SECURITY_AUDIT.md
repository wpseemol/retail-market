# backend-api — Security audit

Tracked from the root index: [`../SECURITY_AUDIT.md`](../SECURITY_AUDIT.md).
Update the **Status** column when an item is fixed (`Open` → `Fixed YYYY-MM-DD`) and log the fix in `CHANGELOG.md`.

- **Last audit:** 2026-12-06 (full re-audit of auth, sessions, uploads, orders, reviews; fixes applied)
- **Method:** `pnpm audit` + manual code review of `src/`
- **Totals:** 1 Critical · 9 High · 10 Medium · 9 Low · 4 Info (open: 0 Critical · 1 High (partial) · 0 Medium · 5 Low · 3 Info)

## Summary

| ID | Severity | Title | Status |
| --- | --- | --- | --- |
| BE-01 | Critical | Client-controlled checkout discount | Fixed 2026-10-15 |
| BE-02 | High | `sharp` < 0.35.5 (librsvg CVE-2026-96889) | Fixed 2026-10-15 |
| BE-03 | High | JWT / encryption secret falls back to a hard-coded default | Fixed 2026-10-15 |
| BE-04 | High | No rate limiting or lockout on login / register | Fixed 2026-10-24 |
| BE-05 | High | Unhandled promise rejections crash the server (oversized ids) | Fixed 2026-10-15 |
| BE-06 | High | Variant generation can exhaust memory / DB | Fixed 2026-10-24 |
| BE-07 | High | Guest review "ownership" = knowing an email or phone | Partial 2026-12-06 |
| BE-08 | Medium | Social login account pre-hijacking | Fixed 2026-12-06 |
| BE-09 | Medium | Regex HTML sanitizer can be bypassed (latent stored XSS) | Fixed 2026-12-06 |
| BE-10 | Medium | Spoofable `X-Forwarded-For` for rate limits / session IPs | Fixed 2026-10-24 |
| BE-11 | Medium | Sessions survive password change; no logout endpoint | Fixed 2026-12-06 |
| BE-12 | Medium | No abuse limits on guest checkout; stock never reserved | Fixed 2026-12-06 |
| BE-13 | Medium | Vendors see other stores' items and full customer contact on orders | Fixed 2026-12-06 |
| BE-14 | Low | Leftover temp uploads inside the public `uploads/` folder | Open |
| BE-15 | Low | No security headers (`helmet`, `nosniff`, `X-Powered-By`) | Fixed 2026-10-24 |
| BE-16 | Low | Raw Prisma error messages returned to clients | Open |
| BE-17 | Low | Account enumeration on register / login | Partial 2026-12-06 (login timing) |
| BE-18 | Low | Vendor business-logic gaps (self-publish shop, search masked PII) | Partial 2026-12-06 (shop forced `pending`) |
| BE-19 | Info | `jwt.verify` doesn't pin `algorithms` | Fixed 2026-12-06 |
| BE-20 | Info | Order numbers use `Math.random()` (9,000 per day) | Open |
| BE-21 | Info | Unbounded `page` allows huge OFFSET scans | Open |
| BE-22 | Info | `withSafeInput` on passwords rejects valid passwords | Open |
| BE-23 | Medium | Public product API exposes `cost_price` | Fixed 2026-12-06 |
| BE-24 | High | Express deps: `proxy-addr` 2.0.7 (critical advisory) + `qs` 6.15.3 DoS ×2 | Fixed 2026-10-15 |
| BE-25 | Low | `deepmerge-ts` < 8 via `prisma` CLI (stack exhaustion, build-time) | Open |
| BE-26 | High | KYC secret reveal accepted any password | Fixed 2026-12-06 |
| BE-27 | High | `/uploads/seller-kyc` block bypassed with `%2D`, `//` or `..` | Fixed 2026-12-06 |
| BE-28 | Medium | Storefront login account limit bypassed with an extra `identifier` field | Fixed 2026-12-06 |
| BE-29 | Medium | No per-account cap on 2FA codes or password re-checks | Fixed 2026-12-06 |
| BE-30 | Medium | Prototype pollution through home-block image `field` path | Fixed 2026-12-06 |
| BE-31 | Low | Safe-input regex backtracking on long strings (ReDoS) | Fixed 2026-12-06 |
| BE-32 | Low | `.env.example` placeholder secrets pass the production length check | Fixed 2026-12-06 |
| BE-33 | Low | No pixel limit on sharp decode (decompression bomb) | Fixed 2026-12-06 |

## Details

### BE-01 · Critical · Client-controlled checkout discount
- **Where:** `src/validators/order.ts:36`, `src/routes/customerOrders.ts:196-208`
- **Issue:** `discount_amount` comes from the request body and is only capped at the subtotal (`Prisma.Decimal.min(requestedDiscount, subtotal)`). Sending `discount_amount: 999999` makes the order cost only the shipping fee. SSLCommerz validation still passes because it compares against the tampered total, so the order becomes `paid`.
- **Fix:** Remove `discount_amount` from `placeOrderSchema`. Accept a `coupon_code` and compute the discount on the server from a coupon table (expiry, usage limits, scope). Frontend counterpart: FE-03.
- **Status:** Fixed 2026-10-15 — `discount_amount` removed from the schema (stripped if sent); `coupon_code` is looked up in `src/lib/coupons.ts` and the discount is computed from the DB subtotal; unknown codes → `400 COUPON_INVALID`. New rate-limited `POST /api/customer/orders/coupon` for the storefront preview. Follow-up: move coupons to a DB table when expiry / usage limits are needed.

### BE-02 · High · Vulnerable `sharp`
- **Where:** `package.json` (`"sharp": "^0.35.4"`)
- **Issue:** `npm audit` reports GHSA-wq5f-xc86-pv6w (librsvg) for `sharp` < 0.35.5. Uploads are processed with sharp.
- **Fix:** `pnpm up sharp@^0.35.5 --filter backend-api`, then re-run the audit.
- **Status:** Fixed 2026-10-15 — `sharp@^0.35.5` in `package.json` plus a root `pnpm.overrides` entry (`sharp >=0.35.5`) so Next's copy is patched too.

### BE-03 · High · Hard-coded secret fallback
- **Where:** `src/lib/env.ts:8-26`
- **Issue:** A missing `JWT_SECRET` only logs a warning, then `"dev-only-change-me"` is used, even in production. Anyone could then sign a `super_admin` token and decrypt stored provider secrets (`settingsEncryptionKey` falls back the same way).
- **Fix:** When `NODE_ENV=production`, exit at startup if `JWT_SECRET` or `SETTINGS_ENCRYPTION_KEY` is missing or shorter than 32 bytes. Don't fall back from the encryption key to the JWT secret.
- **Status:** Fixed 2026-10-15 — `src/lib/env.ts` exits in production when either secret is under 32 bytes; the encryption key only falls back to `JWT_SECRET` in development.

### BE-04 · High · No login throttling
- **Where:** `src/routes/dashboardAuth.ts:48`, `src/routes/customerAuth.ts:27-28`
- **Issue:** `rateLimit()` is only used for product reviews. Staff and customer login, register, social login and refresh have unlimited attempts.
- **Fix:** Per-IP and per-identifier limits with backoff and temporary lockout (shared store such as Redis if multi-instance). Consider MFA for `super_admin` / `admin`.
- **Status:** Fixed 2026-10-24 — `loginIpLimiter` / `loginAccountLimiter` (40/15 min per network, 8/15 min per account), register, refresh, and social login in `src/lib/rateLimit.ts`, on both auth routers. SMS, email, and WhatsApp also have per-target and whole-process hourly caps (`src/lib/outboundBudget.ts`). In-memory, which matches one Passenger process. MFA is still not implemented.

### BE-05 · High · Server crash via unhandled rejections
- **Where:** `src/routes/publicProducts.ts:219-233` (`BigInt(key)` inside a bare async handler); same pattern in `parseId` of `dashboardProducts.ts:44-51`, `dashboardVendors.ts:179-186`, `dashboardBrands.ts`, `dashboardCategories.ts`; `BigInt(String(req.params.id))` in `dashboardSiteSettings.ts:780,822,882`.
- **Issue:** Express 4 doesn't catch rejected promises. `GET /api/products/99999999999999999999` makes Prisma throw, the rejection is unhandled, and Node exits.
- **Fix:** Wrap every async handler in `asyncHandler` (or move to Express 5). Cap ids with `^\d{1,19}$` + max BIGINT check (reuse `productIdField`). Add a `process.on("unhandledRejection")` logger.
- **Status:** Fixed 2026-10-15 — `express-async-errors` imported in `server.ts` sends every async rejection to the error middleware; `process.on("unhandledRejection")` logs anything else; new `src/utils/ids.ts` `parseBigIntId` (1–19 digits, ≤ max BIGINT) used by `publicProducts`, the dashboard `parseId` helpers, site settings and notifications.

### BE-06 · High · Variant explosion
- **Where:** `src/routes/dashboardProducts.ts:56-62, 114, 192-208, 286-296`
- **Issue:** `type: "variable"` with 5 options × 40 values and no `variants` builds 40⁵ ≈ 102 million combinations, then inserts them one by one.
- **Fix:** Reject when the product of value counts exceeds 200 (matching `variants.max(200)`); insert with `createMany` in one transaction.
- **Status:** Fixed 2026-10-24 — `productBodySchema` rejects a variable product whose options would create more than 200 variants, and `replaceOptionsAndVariants` stops before writing options. Inserts are still one `create` per variant, capped at 200.

### BE-07 · High · Weak guest review ownership
- **Where:** `src/routes/productReviews.ts:186-197, 237-268`, `src/lib/productReviews.ts:25-41, 97-108`
- **Issue:** Knowing someone's email or phone reveals whether they bought a product, their order id and shipping name, and lets an attacker post, edit or delete reviews as them.
- **Fix:** Require a one-time code (or order number + email) for guests; stop returning `orderId` / `authorName` from `check-eligibility`.
- **Status:** Partial 2026-12-06 — signed-in callers are matched by account only; guest email/phone only match guest orders and guest reviews, so a registered customer can't be impersonated; `orderId` is no longer returned and `authorName` is shortened (`Rahim K.`). Guest orders still rely on knowing the checkout email/phone — add an emailed/SMS code to close this fully.

### BE-08 · Medium · Social login pre-hijacking
- **Where:** `src/controllers/customerAuthController.ts:149-160, 423-435`
- **Issue:** An attacker registers the victim's email with a password; when the victim later signs in with Google/Facebook/Apple, the provider is linked and the attacker's password still works.
- **Fix:** When linking to an unverified account, clear the password and revoke sessions, or require email verification before password login.
- **Status:** Fixed 2026-12-06 — linking to an account with no `email_verified_at` clears its password and revokes its sessions (`customerAuthController.ts`).

### BE-09 · Medium · Bypassable HTML sanitizer
- **Where:** `src/lib/richHtml.ts:3, 55-77`
- **Issue:** The tag regex requires whitespace after the tag name, so `<iframe/srcdoc=...>` and `<a/href="javascript&colon;...">` pass unchanged. Not rendered as HTML anywhere today, but it's stored XSS waiting to happen.
- **Fix:** Replace with an allowlist sanitizer (`sanitize-html` or DOMPurify + jsdom).
- **Status:** Fixed 2026-12-06 — `rebuildAllowedHtml` tokenizes tags, keeps only allowlisted tags/attributes, escapes everything else, decodes entities before checking `href` (rejects `javascript:`, `//host`, `/\host`). Mirrored in `frontend/src/lib/safeHtml.ts`.

### BE-10 · Medium · Spoofable client IP
- **Where:** `src/server.ts:43` (`trust proxy 1`), `src/lib/rateLimit.ts:18`, `src/lib/userSession.ts:80-86`, `src/routes/publicAnalytics.ts:37-43`
- **Issue:** `clientIp()` takes the first `X-Forwarded-For` entry, which the client controls. Rate limits can be bypassed and session/analytics IPs forged. The frontend proxy forwards the client's header unchanged (FE-06).
- **Fix:** Use `req.ip` everywhere and set `trust proxy` to the real proxy addresses.
- **Status:** Fixed 2026-10-24 — `trust proxy` stays `1` (Passenger is the only hop). Session IPs, analytics, and rate limits use `clientAddress()` (`req.ip`). The storefront may pass a shopper IP only with `PROXY_IP_SECRET` (`X-Client-Ip-Secret` + `X-Real-Client-Ip`). The raw `X-Forwarded-For` header is not trusted.

### BE-11 · Medium · Sessions not revoked
- **Where:** `src/middleware/auth.ts:32-39`, `src/routes/dashboardAuth.ts:396-399`
- **Issue:** Password change doesn't revoke sessions, `requireAuth` never checks `sid`, and there is no logout endpoint. Customer refresh tokens last 365 days.
- **Fix:** Revoke other sessions on password change; add `POST /logout` for customers and staff (dashboard counterpart: DB-02); optionally check `sid` / token version in `requireAuth`.
- **Status:** Fixed 2026-12-06 — `requireAuth` checks the `sid` session (`401 SESSION_REVOKED`); `POST /api/auth/logout` + `POST /api/dashboard/auth/logout`; password change and 2FA enable/disable revoke other sessions. Customer refresh tokens no longer rotate (the storefront couldn't persist rotations); revocation still ends them.

### BE-12 · Medium · Checkout abuse and overselling
- **Where:** `src/routes/customerOrders.ts:106, 160-169`
- **Issue:** Order placement has no rate limit (each order fans out notifications and an SSLCommerz session) and stock is checked but never decremented.
- **Fix:** Rate-limit order placement and payment retry; decrement stock atomically (`updateMany where stock_qty >= qty`) in the order transaction.
- **Status:** Partial 2026-10-30 — `orderPlaceLimiter` (10 / 10 min), `shippingQuoteLimiter`, `paymentRetryLimiter`, and a global `/api` limiter (300 / min) in `src/lib/rateLimit.ts` (memory or Redis via `REDIS_URL`).
- **Status:** Fixed 2026-12-06 — `src/lib/orderStock.ts` reserves stock atomically in the order transaction (`409 ITEM_UNAVAILABLE`) and releases it once on cancel/delete (`Order.stock_reserved`).

### BE-13 · Medium · Vendor order over-exposure
- **Where:** `src/routes/dashboardOrders.ts:117-177, 198-215, 397-437`
- **Issue:** On multi-store orders a vendor sees other stores' items/prices and the customer's full email and phone, including in CSV export.
- **Fix:** For vendors, filter `items` to their own products and mask contact details (`maskEmail`).
- **Status:** Fixed 2026-12-06 — `forVendor()` in `dashboardOrders.ts` keeps only the vendor's lines and nulls customer email/phone, street address and payment transaction ids (list, detail, CSV).

### BE-14 · Low · Temp uploads in public folder
- **Where:** `src/routes/dashboardProducts.ts:878-885`, `src/middleware/upload.ts:63-69`
- **Fix:** Write multer temp files to `os.tmpdir()` and delete every file on failure.

### BE-15 · Low · No security headers
- **Where:** `src/server.ts:41-59`
- **Fix:** `app.use(helmet())`, `app.disable("x-powered-by")`, `nosniff` + restrictive CSP on `/uploads`.
- **Status:** Fixed 2026-10-24 — `x-powered-by` is off. Every response sets `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and HSTS in production. `/uploads` gets those same headers. A CSP was not added on image responses.

### BE-16 · Low · Internal errors leaked
- **Where:** `src/routes/dashboardProducts.ts:540-543, 726-729` (`err.message` returned)
- **Fix:** Map known Prisma codes (P2002, …) to friendly messages; log the rest.

### BE-17 · Low · Account enumeration
- **Where:** `src/controllers/customerAuthController.ts:135-146, 187-202`
- **Fix:** Generic messages; run a dummy bcrypt compare when the user doesn't exist.
- **Status:** Partial 2026-12-06 — both login handlers run a dummy bcrypt compare for unknown accounts. Register still answers "email taken".

### BE-18 · Low · Vendor business-logic gaps
- **Where:** `src/routes/dashboardVendors.ts:57, 467` (vendor can create an `active` shop); `src/routes/dashboardReviews.ts:120-129` (search on masked `author_email` / `author_phone`).
- **Fix:** Force `pending` for vendor-created shops; disable email/phone search for vendors.
- **Status:** Partial 2026-12-06 — vendor-created shops are always `pending`. Review search on masked contact is still open.

### BE-19 – BE-22 · Info
- **BE-19:** `src/lib/token.ts:60` — pin `algorithms: ["HS256"]` in `jwt.verify`.
- **BE-20:** `src/routes/customerOrders.ts:96-103` — use `crypto.randomInt` for order numbers.
- **BE-21:** `src/routes/publicProducts.ts:27` and other list routes — cap `page`.
- **BE-22:** `src/routes/customerAuth.ts:76, 82` — don't run passwords through `withSafeInput`.

### BE-23 · Medium · `cost_price` in public responses
- **Where:** `src/lib/productCatalog.ts:128` (`cost_price: decimalToNumber(row.cost_price)` inside `toPublicProduct`), served by `GET /api/products` and `GET /api/products/:idOrSlug`.
- **Issue:** Found 2026-10-08. Every product currently has it `null`, but once a vendor fills it in, anyone can read the store's purchase cost / margin.
- **Fix:** Drop `cost_price` from `toPublicProduct` (keep it only in dashboard serializers).
- **Status:** Fixed 2026-12-06.

### BE-24 · High · Vulnerable Express dependencies
- **Where:** `express@4.22.2` → `proxy-addr@2.0.7`, `qs@6.15.3` (`pnpm-lock.yaml`)
- **Issue:** Found 2026-10-15. `proxy-addr` < 2.0.8 (GHSA-jqcg-44mw-7w3h, critical) lets IPv4-mapped IPv6 addresses match trusted subnets, so `req.ip` can be spoofed when `trust proxy` uses addresses/subnets. Today `trust proxy` is a hop count (`1`), which limits the impact, but the BE-10 fix moves to address-based trust. `qs` < 6.16.0 has an array-limit bypass (GHSA-x5fp-wj9c-mxmx) and an `isBuffer` DoS (GHSA-4mjr-xmp4-gh2g) on query-string parsing.
- **Fix:** Update Express to the latest 4.x (or add `pnpm.overrides` for `proxy-addr@>=2.0.8` and `qs@>=6.16.0`), then re-run `pnpm audit`.
- **Status:** Fixed 2026-10-15 — root `pnpm.overrides`; lockfile now resolves `proxy-addr@2.0.8`, `qs@6.16.0`.

### BE-25 · Low · `deepmerge-ts` via Prisma
- **Where:** `prisma` → `@prisma/config` → `deepmerge-ts` (GHSA-ggr8-5vv4-36mx)
- **Issue:** Found 2026-10-15. Stack exhaustion on recursive objects; only reached by the Prisma CLI config loader, not request handling.
- **Fix:** Upgrade `prisma` / `@prisma/client` when a release pulls `deepmerge-ts@>=8`, or override it.

### BE-26 – BE-33 · Found 2026-12-06
- **BE-26 (High):** `routes/dashboardKyc.ts` `/reveal` checked `if (!ok)` on an object, so any password revealed KYC provider secrets. Fixed — uses the guard's `ok`/`status`/`body`.
- **BE-27 (High):** `server.ts` blocked `/uploads/seller-kyc` by raw prefix; `express.static` decodes and normalises, so `seller%2Dkyc`, `//seller-kyc`, `products/../seller-kyc` served ID scans. Fixed — decoded + normalised first-segment check; dotfiles denied.
- **BE-28 (Medium):** `loginAccountLimiter` keyed on `email || identifier || username`; the storefront handler reads only `email`, so a random `identifier` gave a fresh bucket each try. Fixed — per-route key functions.
- **BE-29 (Medium):** `/login/2fa`, `/2fa/confirm`, `/2fa/disable`, `/2fa/recovery-codes`, change-password had only the IP limit. Fixed — 6 / 15 min per account for codes, 10 / 15 min per user for re-checks.
- **BE-30 (Medium):** home-block image `field` path accepted `constructor.prototype.x` / `__proto__`. Fixed — schema refine + `setByPath` guard.
- **BE-31 (Low):** `\bselect\b.+\bfrom\b` and `preg_replace\s*\([^)]*\/e` backtrack badly on long input. Fixed — bounded quantifiers (also in frontend/dashboard copies).
- **BE-32 (Low):** `JWT_SECRET="change-me-to-a-long-random-secret"` passes the 32-byte check. Fixed — placeholder patterns refused in production.
- **BE-33 (Low):** sharp decoded up to its 268 MP default. Fixed — `limitInputPixels: 50_000_000`.

## Done well
- SSLCommerz settlement re-validates with the gateway (tran_id, amount, currency); fail/cancel only touch pending attempts.
- Item prices and shipping always come from the DB (apart from BE-01).
- Customer addresses, cart, wishlist, notifications and orders are scoped by token `user_id` — no IDOR found.
- `requireRoles` uses the DB role, not the token; banning revokes sessions.
- Uploads: magic-byte sniffing, UUID names, sharp re-encode + size re-check, SVG/HTML/PHP blocked, path containment on delete.
- Only tagged-template `$queryRaw`; no `$queryRawUnsafe`, `child_process` or `eval`.
- Verification codes are HMAC-hashed and compared with `timingSafeEqual`, with attempt caps.
- CSV export escapes formulas; CORS is an allowlist; refresh tokens rotate with reuse detection; provider secrets stored with AES-256-GCM.

## Audit history
| Date | Notes |
| --- | --- |
| 2026-10-08 | Initial audit (BE-01 – BE-22). |
| 2026-10-08 | Added BE-23 (found while adding `/api/products/price-range`). |
| 2026-10-15 | Re-audit: BE-01 – BE-23 all still open in code (`sharp` still resolves to 0.35.4; `rateLimit` now keys on `req.ip`, but `userSession.ts` / `publicAnalytics.ts` still read raw `X-Forwarded-For`). Added BE-24, BE-25 from `pnpm audit`. |
| 2026-10-15 | Fixed BE-01, BE-02, BE-03, BE-05, BE-24. Workspace `pnpm audit` down to 2 high (BE-25 `deepmerge-ts`, FE-02 `braces` — no patch yet). |
| 2026-12-06 | Full re-audit. Fixed BE-08, BE-09, BE-11, BE-12, BE-13, BE-19, BE-23; partial BE-07, BE-17, BE-18. Found and fixed BE-26 – BE-33. Verified live: logout → `401 SESSION_REVOKED`, login limit 429 after 8 even with extra fields, 2FA 429 after 6, KYC path tricks all 404. |

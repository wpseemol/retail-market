# dashboard — agent guide

Vite + React + TypeScript + shadcn/ui admin panel for the Niyenin retail market.
Talks to `backend-api` (port 8001) with Bearer auth.

- **Port:** 4173 (`vite --port 4173 --strictPort`). 5173 sits inside a Windows reserved range (5141–5240), so binding it fails with `EACCES`. Current production is Vercel (`vercel.json`, see [`../DEPLOY.md`](../DEPLOY.md)). Vercel Root Directory is `dashboard` (CLI uploads that folder only), so deploy uses `package-lock.json` + `npm ci` — not the monorepo pnpm lockfile. Locally keep using root `pnpm`. The browser calls same-origin `/api`; the Vite proxy and `api/gateway.js` add `API_PUBLIC_KEY` and `API_SECRET_KEY`. The browser also sends the staff access token as `X-Staff-Token` and a `rm_access` cookie so a dropped `Authorization` header still reaches the API. Do not prefix the app keys with `VITE_`. `pnpm dev` reads `.env.dev`; `pnpm build` and `pnpm start` read `.env.prod`. The nginx image in `docker-compose.prod.yml` stays for a later VPS.
- **Staff auth storage:** access/refresh tokens and user JSON are sealed in `localStorage` via `lib/secureStorage.ts` (not plain JSON in DevTools; migrates old `sessionStorage` keys once). Short-lived readable `rm_access` cookie remains for the API proxy. Staff + vendor refresh JWTs default to ~365d (`JWT_STAFF_REFRESH_EXPIRES_IN` / `JWT_VENDOR_REFRESH_EXPIRES_IN`); `AuthSessionGuard` re-validates `/me` on focus — expiry is API refresh failure → logout. User-initiated logout must go through `signOutStaff()` (`lib/api.ts`), which revokes the server session via `POST /api/dashboard/auth/logout` before clearing local state. Set `PROXY_IP_SECRET` on the dashboard host (same value as the API) so `api/gateway.js` can pass each staff member's real IP to the login limiter.
- **Staff TOTP 2FA:** Optional for all roles. Profile “Authenticator (2FA)” card enables / regenerates recovery / disables. Login only shows a code challenge when 2FA is already on (`LoginPage` + `TotpCodeInput` auto-submit). Validators in `lib/validators/twoFactor.ts`.
- **CSRF + reCAPTCHA:** Login fetches `/api/csrf` and `/api/auth/captcha-config`, sends `X-CSRF-Token` + body tokens. Super admin configures Google reCAPTCHA under Settings → Integrations → reCAPTCHA (v2 default, optional v3).
- **Become a seller:** Support → Seller applications (`SELLER_APPLICATION_ROLES` = admin + super_admin). Settings → KYC for staff vs paid API mode. Approving creates the store; fee plan remains super_admin-editable afterward.
- **Home content:** Content → Home content (`HOME_CONTENT_ROLES` = admin + super_admin) edits the hero slider (up to 8 slides, `HeroSliderEditor`, block `hero_slider`; also image + text animations with their times, and the mouse cursor: 4 built-in SVG styles × 3 sizes or an uploaded icon) plus the hero side card, welcome modal, promo slider and other home blocks. Hero and promo slides need their own images and a storefront CTA (`/shop/{slug}`); price labels must be in Taka (৳ / Tk / BDT), never `$`. Shared block load/save hook: `components/settings/home/blockApi.ts`. Full Site settings (payments, SMS, etc.) stay super_admin; Settings → Home remains for section order.
- **API reference:** [`../backend-api/API.md`](../backend-api/API.md)
- **Change log:** [`CHANGELOG.md`](./CHANGELOG.md) — append every change you make here.
- **Security audit:** [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md) — mark items `Fixed YYYY-MM-DD` when resolved and update the root [`../SECURITY_AUDIT.md`](../SECURITY_AUDIT.md) counts.

## Scripts

| Script | What it does |
| --- | --- |
| `dev` | Vite dev server on 4173 |
| `build` | `tsc -b && vite build` |
| `start` | Serve the production build on 4173 (`vite preview`). Run `build` first, and stop `dev` if that port is already taken. |
| `type-check` | `tsc -b --noEmit` style check — run before finishing |
| `lint` | ESLint |

## Folder structure

```
dashboard/
├── public/logo/niyenin-print.png   # wordmark used on printed invoices
└── src/
    ├── main.tsx                    # providers: Theme, Confirm, Router, Toaster
    ├── App.tsx                     # route tree, one ProtectedRoute block per RBAC domain
    ├── pages/                      # route pages grouped by feature domain; each folder has an index.ts barrel
    │   ├── auth/                   # LoginPage
    │   ├── overview/               # HomePage (KPIs, charts, world map), RolePage (role workspaces)
    │   ├── account/                # ProfilePage, NotificationsPage
    │   ├── orders/                 # OrdersPage, OrderDetailPage
    │   ├── catalog/                # products/, categories/, brands/ (list + create + edit + BrandShowcasePage)
    │   ├── stores/                 # StoresPage, StoreCreatePage, StoreEditPage, StoreDesignPage
    │   ├── marketing/              # SeoSettingsPage (/seo, super_admin + admin)
    │   ├── access/                 # UsersPage, UserEditPage (staff management)
    │   ├── support/                # Reviews, SellerApplications, Support*: vendor help center (/support/tickets), staff inbox (/support/inbox), channel settings (/support/settings)
    │   └── system/settings/        # super_admin only: SiteSettingsLayout + context/tabs, then
    │       ├── storefront/         #   identity, header, footer, home, shop, social share
    │       ├── integrations/       #   credentials: social login, SMS, WhatsApp, email, payment, shipping, reCAPTCHA
    │       ├── tracking/           #   analytics, pixels
    │       └── audit/              #   history, backups (card UI like Social login; super_admin ZIPs)
    ├── layouts/
    ├── components/
    │   ├── ui/                     # shadcn primitives
    │   ├── dashboard/page-shell.tsx  # PageHeader (lists), PageHero (forms), FormSection, StickyFormActions
    │   ├── motion.tsx              # LazyMotion `m` + useMotionSafe; pageEnter ≠ login FadeUp
    │   ├── providers/ConfirmProvider.tsx  # useConfirm()
    │   ├── orders/                 # order badges, drawer, status dialog, invoices
    │   ├── support/                # support badges, thread + composer, NewSupportDialog, channel picker, ticket rows
    │   ├── users/                  # CreateUserDialog, VerifyUserDialog, ReauthField (super admin: verified create / verify without OTP; proof = 2FA code if on, else password)
    │   ├── reviews/                # review stars, status/verified badges, vendor reply dialog
    │   ├── seo/                    # SeoPreview (Google snippet, share card, char counter)
    │   ├── showcase/               # ShowcaseEditor (store + brand page designer), preview, image slot
    │   ├── overview/               # OverviewCharts (Recharts via ui/chart), WorldMap (d3-geo, lazy)
    │   ├── content/                # FAQ / Terms editor sections (hero, help box, SEO, status), useContentPage
    │   ├── brands/                 # brand form shell, BrandLinkedStoreCard
    │   ├── shops/                  # StoreTeamSection (owner + helpers)
    │   ├── categories/             # category form shell, icon picker, CategoryImportDialog (CSV / ZIP with images)
    │   └── products/               # product form shell, gallery, ProductImportDialog, ProductBulkEditDialog
    ├── lib/
    │   ├── api.ts                  # apiFetch / apiDownload (Bearer)
    │   ├── orders.ts               # order labels, roles, delete rules
    │   ├── reviews.ts              # review types, status meta, per-role status rules (mirror the API)
    │   ├── seo.ts                  # SEO page keys, limits, title template helper
    │   ├── showcase.ts             # showcase sections, hero styles, social hosts, contrast helpers
    │   ├── contentPages.ts         # FAQ / Terms page types, API paths, list limits
    │   ├── rbac.ts                 # route role lists named after the TARGET_REQUIREMENTS.md RBAC matrix
    │   ├── imagePresets.ts         # image ratio / size hints per upload type
    │   ├── siteBranding.ts         # cached branding + getPrintBranding()
    │   └── validators/             # Zod schemas + safeInput helpers (catalogView grid4|3|2|list + page sizes)
    ├── hooks/
    └── store/                  # Zustand: staff session, connection, unsaved edits
```

## Conventions

- **Forms:** create/edit forms use shadcn `Form` + react-hook-form + `zodResolver`, schemas in `src/lib/validators/`. Every string goes through the safe-input helper. Edit screens keep Save disabled until something changed, and while the browser is offline.
- **Image dimensions:** every image field shows `<ImageSizeBadge preset=… />` next to its label.
  - Before uploading, run `await checkImageDimensions(file, preset)` from `src/lib/imagePresets.ts` after the type / size check, and show its `message`.
  - The rule (shape within 3%, at least the preset size) matches the API.
  - Never add an image field without a preset.
- **Uploads:** pre-check type and size in the UI; helper text always says the image is resized on the server (e.g. `JPEG, PNG, WebP, or GIF · max 1 MB · always resized on the server`). Show the ratio hint from `imagePresets.ts`.
- **Feedback toasts:** `<Toaster />` (`src/components/ui/sonner.tsx`, brand-themed) is mounted in `main.tsx`.
  - Editors that load data in an effect must wrap page-provided `onError` / `onSuccess` with `useStableCallback` (`src/hooks/use-stable-callback.ts`) — never list them as effect deps, or every toast reloads the form and wipes edits.
  - Pages that keep `success` / `error` state call `useToastMessages(success, error)` from `src/hooks/use-toast-messages.ts`. Reset both to `null` before each request.
  - List pages use `toastNotice({ tone, text })`, or call `toast.success()` / `toast.error()` from `sonner` directly.
  - Never use `alert`.
- **Destructive actions:** always `const confirm = useConfirm()` and `await confirm({ title, description, tone: "destructive" })`. Never `window.confirm`.
- **Page changes:** `NavigationProgress` in `main.tsx` shows a green top bar on reload and on each route change (`react-top-loading-bar`).
- **Layout & motion:** list/analytics pages use flat `PageHeader` (Geist Sans, title + muted subtitle + actions — see `.cursor/skills/dashboard-design`). Optional `PageToolbar` / `PagePanel` for filter strips and table shells. Create/edit flows use green `PageHero`, plus `FormSection` / `StickyFormActions`. Route changes use `pageEnter` (fade + slight x) in `DashboardLayout`; login uses `FadeUp` rise; page chrome prefers `FadeIn` so nav does not replay the login motion. `Stagger` for small lists only — no layout animations or `AnimatePresence` on large tables. Sidebar groups: Workspace / Marketing / Content / Support / System. Site settings uses a sticky left group nav (desktop) and shared `SettingsSection` / `SettingsCard` chrome.
  - Route changes already fade in through `DashboardLayout`.
  - For small enter effects, use the `tw-animate-css` classes (`animate-in fade-in zoom-in-95 duration-300`, with `key={url}` to replay on change).
  - `prefers-reduced-motion` is handled globally in `index.css`.
- **Roles:** catalog mutations are for `super_admin | admin | moderator`; hide or disable actions the current role cannot perform and show why (title tooltip). Product create/edit for elevated includes **Niyenin (platform)** (`PRODUCT_PLATFORM_VENDOR_VALUE` → API `vendor_id: null`); vendors only ever work on their own store’s products.
- **Stores, brands & SEO:** `STORE_ROLES` (list + page design: super_admin, admin, vendor), `STORE_MANAGE_ROLES` (create: super_admin, vendor), `STORE_EDIT_ROLES` (settings page: super_admin, admin, moderator, vendor — helpers/owners via membership), `STORE_TEAM_ROLES` (add/remove helpers: super_admin, admin, moderator), `STORE_FEE_ROLES` (fee plan: super_admin only), `STORE_DELETE_ROLES` (super_admin), `SEO_ROLES` (global SEO: super_admin, admin), `BRAND_SHOWCASE_ROLES` (brand page: super_admin, admin, linked vendor — the API checks the link), `BRAND_OWNER_ROLES` (link a brand to a store: super_admin, admin). Store edit shows Fee plan + Team (`StoreTeamSection`); order detail shows `settlements[]` platform fee vs vendor net. Brand detail returns `permissions { manage, assign_owner, showcase }`; use it instead of guessing from the role. The products list likewise returns `permissions { export, import, bulk_edit, bulk_edit_pricing, bulk_delete, all_stores }` for the CSV and bulk tools.
- **Social links:** Settings → Footer has `SocialLinksEditor` — add / edit URL / remove (confirm) / drag to reorder; reorder + remove save instantly (`PATCH /site-settings/chrome`), URLs via "Save links". Networks without a URL are hidden on the storefront. Header settings no longer edits social URLs.
- **Customer chats:** vendors (store owner / helpers) answer shoppers in Support → Customer chats; moderators see only the chats started without a product (`kind: "support"`); super admin and admin see and can answer every chat (`chat.oversight`, they never clear a store's unread). Super admins get Retention & backup and admins get a read-only Chat backup (`components/chats/ChatDataDialog.tsx`, API `/api/dashboard/chat-data`, `can_configure`). The thread header shows the product card with a storefront link, messages can carry a product card (`ProductMessageCard`), avatars fall back to `avatar_preset`, and links inside messages are clickable. Effects must not depend on page-provided callbacks (use `useStableCallback`). The chat socket goes through Vite's `/ws` proxy locally and `VITE_WS_URL` on Vercel (`/chats`, `STORE_CHAT_ROLES`, API `/api/chat?as=store`). `useStoreChatSocket` is mounted in the sidebar so the store shows Online to shoppers while the dashboard is open (WebSocket, or `POST /api/chat/heartbeat` when sockets are blocked). Notifications link to `/chats?c=<id>`.
- **Closed chats:** when the shopper or store owner deletes a conversation (`chat.closed`, live `closed` event) only admins / super admins still see it (Closed pill, banner, no composer); the store team and moderators lose it at once (the open thread closes with a toast). A new message reopens it. Store owners delete their own website-support chat with **Delete chat** (confirm popup → `DELETE /api/chat/conversations/:id`).
- **Website support in chats:** `ChatMessage.staff` messages render with `SupportBadge` (indigo bubble); store owners see them as incoming, staff as theirs. Super admin / admin use `DirectMessageDialog` (`components/chats/`) — **New message** on Customer chats, **Message** on Users and Stores cards — which posts to `/api/chat/direct`. Vendors also get their website-support chats in the list (`StoreChat.viewAs = "customer"` → thread / reply use `as=customer`).
- **Support:** vendors raise live chats / tickets from Help & support (`SUPPORT_REQUEST_ROLES`, API `/api/support`); moderator (tier 1), admin (tier 2) and super_admin (tier 3, final appeal) answer in the inbox — moderators and admins see **only their own tier** (moderators take every new request, an admin only gets a ticket a moderator escalated); the super admin sees **every tier** (Tier filter, `all_tiers`) but only watches lower tiers: the composer is replaced by a "Reply as super admin" button (`permissions.stepping_in`) until he chooses to step in (`SUPPORT_INBOX_ROLES`, API `/api/dashboard/support`). Channels (live chat, ticket, email, phone / WhatsApp) are toggled in Support channels (`SUPPORT_SETTINGS_ROLES`). Use `useSupportThread` for any conversation view — it polls `?after=<lastId>` (no websockets). Ticket detail returns `permissions { can_act, can_reply, can_escalate, next_tier, own_tier, stepping_in }`; use it instead of checking the role. Keep `lib/support.ts` categories / limits in sync with `backend-api/src/validators/support.ts`.
- **Dependencies:** the repo is a pnpm workspace — add packages with `pnpm add <pkg> --filter dashboard` (never `npm install`, it breaks the `.pnpm` links).
- **Charts:** use the shadcn wrapper in `src/components/ui/chart.tsx` (`ChartContainer`, `ChartTooltipContent`) with Recharts, and colour series with the `--chart-1…6` tokens so light / dark both work.
- **Content pages:** `pages/content/` holds `FaqPageEditor` (`/content/faq`) and `TermsPageEditor` (`/content/terms`), guarded by `CONTENT_PAGE_ROLES` (super_admin, admin). List items use `useFieldArray({ keyName: "_key" })` because each item has its own `id`. Keep `src/lib/validators/contentPage.ts` in sync with the API schema.
- **Pages & routes:** put new pages in the matching domain folder under `src/pages/`, export them from that folder's `index.ts`, and import from the barrel in `App.tsx`. Guard routes with the role lists from `src/lib/rbac.ts` instead of inline arrays, and keep those lists in sync with the backend's `requireRoles(...)`. Anything that edits global config or stores credentials goes under `pages/system/` (super_admin only); secrets-bearing settings go in `system/settings/integrations/`.
- **Product card theme:** Settings → Shop has a theme picker (`ProductCardThemePicker`, ids in `src/lib/productCardThemes.ts`) saved as `shop_card_theme`. A new theme needs: the id in the API enum + both `productCardThemes.ts` files, a preview look in the picker, and tokens in the storefront.
- **Backups:** Settings → Backups (`/settings/backups`, super_admin). Lists dated runs from `GET /api/dashboard/backups`, can `POST …/run`, `DELETE …/:stamp` (behind a `useConfirm` popup), and downloads uploads/database ZIPs via `apiDownload` (API re-verifies super_admin on each download).
- **Bangla versions:** categories, brands, stores and products have optional `*_bn` name / description fields (same slug; products use `ProductBanglaSection`). Use `BanglaVersionFields` (state pages) or `BanglaVersionFormFields` (shadcn `Form`) from `components/dashboard/bangla-version-fields.tsx`: the switch is off by default, starts on in edit when Bangla text exists, and turning it off with text asks `useConfirm()` first. Send `null` when the switch is off.
- **Printing:** `window.open` must happen synchronously in the click handler, so branding comes from the synchronous `getPrintBranding()`.

## Workspace rules

See `../.cursor/rules/`: `form-upload-security.mdc`, `confirm-destructive-actions.mdc`, `changelog-tracking.mdc`.

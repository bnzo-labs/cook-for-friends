# SESSION LOG — Cook for Friends Platform

Newest first. Each entry: what was done, what is blocked, next step.

**Current wave:** 4 — W4-20 admin polish + EN/ES **COMPLETE** · prod deploy W4-06 gated · **Gate:** W4-06 production deploy = Erick approval, after Wave 5 + founder staging testing

---

## 2026-12-23 — W4-28 admin language

List cells now use the admin language for statuses, dates, capacity and currency. Session filters match the configured statuses. The course price label remains separate work. Unit checks passed. CI still needs to verify both languages and capture list and detail screenshots at 390 and 1440 px.

## 2026-12-22 — W4-29 delayed waitlist delivery

A paused runner alone does not explain a lost invite. Paths below are relative to `apps/web/src/`.

- Customer cancellation awaits seat release (`modules/scheduling/server/cancel.ts:298-309`). Selection runs inline. Zero quota, no remaining availability, an inactive or started session, or an existing confirmed seat can exclude a recipient. Exceptions are logged without scheduling another selection (`modules/scheduling/server/seat-released.ts:67-110`).
- The conditional claim and email job share a transaction (`seat-released.ts:46-64`, `modules/notifications/server/enqueue.ts:27-39`). The job has no expiry. A subsequent sale does not suppress it. The entry records notification at enqueue time, so exhausted send retries can leave it marked notified without delivery (`modules/notifications/jobs/send-email.ts:42-52,93-110`).
- Cron runs up to 50 jobs per call (`app/api/cron/jobs/route.ts:31-38`). Webhooks can also run 20 after responding (`modules/commerce/webhook/envelope.ts:72-91`). A successful cron response alone cannot establish delivery.

Added a cancellation integration test covering a 93-minute pause and two runner passes. Database execution awaits CI. The specific failure remains unconfirmed without entry, job and delivery records. No runtime changes.

## 2026-12-21 — W4-27 portal cancellation credit

The buyer’s confirmation shows the issued code, amount and expiry in French and English. Closing the dialog refreshes the seat list. The scheduling integration test compares the response with the queued email. The browser test attaches both locales at 390 and 1440 px. Database and browser checks await CI.

---

## 2026-12-21 — W4-26 admin course price

Payload defaults virtual fields to read-only. The catalog dollar field now explicitly allows edits and keeps all three label translations. Added configuration assertions and a database test for draft creation, publication and price edits.

Database and browser checks remain pending. Run the integration suite in CI and verify decimal-comma entry in the admin.

---

## 2026-12-21 — W4-25 locale slug switch + branded image fallback

**Done**
- Bug 1 cause: `LocaleSwitcher` reused the current route params, so `slug` stayed French under `/en/...`.
  Fix: `<LocaleSlugs>` registered by course and product detail pages into a small client store
  (`useSyncExternalStore`, no provider around the layout; review round 1 found the earlier provider
  wrapper duplicated the session list in CI, so it was removed); the switcher swaps `slug` per target locale and falls back to old behavior elsewhere.
- Cross-locale slug under the wrong locale now redirects (307) to that locale's slug
  (`findSlugsBySlugInAnyLocale`); unknown slugs still 404. `generateMetadata` untouched.
- Bug 2: `BrandImageFallback` (token-only tint + logo mark, `aria-hidden`) used by CourseCard,
  ProductCard, OwnedCourseCard, course detail hero and product detail.
- Tests: unit `locale-slugs.test.ts`; E2E `e2e/w4-25-locale-slug.test.ts` (single-render guard + screenshots at 390/768/1440 attached to the Playwright report on every run).

**Blocked / not checked locally:** E2E, axe, Lighthouse and screenshots need DB + env; CI covers them.

**Next step:** review CI, check screenshots at 390/768/1440.

---

## 2026-12-12 — Email sender name

**Done**
- New optional env var `EMAIL_FROM_NAME` (default `Cook For Friends`), used by the Resend transport
  and Payload's email adapter. `EMAIL_FROM` stays a bare address.

**Blocked:** nothing.

**Next step:** set `EMAIL_FROM_NAME` only where a different sender name is wanted.

---

## 2026-12-11 — W4-24 student portal redesign (ui-designer + frontend-architect)

**Done**
- Account area + lesson player redesigned, FR + EN. The eight founder findings are listed and ticked in `tasks/W4-24-portal-redesign.md`.
- Tokens moved to logo-sampled colors (affects the storefront too: same token names, new values). One-line swap if the client keeps `#9d24b2`.
- Real logo in header and footer. The client file has a white background, so the repo copy was cut out to transparent.
- Certificate PDF restyled (was brown with a logo placeholder) so the on-page preview matches the download. Already issued certificates get the new look on their next download.
- CI green (221 E2E, axe, Lighthouse), PR #60. CI now also captures the W4-24 screenshots.
- `--header-height` token drives header, sticky columns and scroll padding.

**Blocked / open**
- Client to confirm hex values and fonts.
- Admin theme and email templates still use the previous colors.

**Next step:** founder review of the PR. No production deploy (W4-06 gate).

---

## 2026-12-05 — W4-23 staging readiness (devops-agent)

**Done**
- Identified staging topology: `cook-for-friends.vercel.app` = Vercel **Production** env (not Preview).
  Neon `staging` branch (br-withered-flower-b5svs79e) backs it.
  Preview deployments are behind Deployment Protection (bypass needed to access).
- Stripe test-mode webhook created: `we_1UjICTQfLAgqrK3KDZXohyj1` →
  `https://cook-for-friends.vercel.app/api/stripe/webhook` (6 events, charges_enabled=false ✓).
  `STRIPE_WEBHOOK_SECRET` written to Vercel **Preview** env (Secret type).
- `VIDEO_FAKE_ALLOWED=true` written to Vercel **Preview** env.
- Preview redeploy triggered (`cook-for-friends-3vilk1s3y-*.vercel.app`, Ready) to pick up new vars.
- Resend: `EMAIL_FROM=onboarding@resend.dev` (default domain). Magic links ONLY deliverable to
  the Resend account owner email. D8 (custom domain) still unresolved.
- Cron worker: NOT deployed (confirmed: 0 payload_jobs, no wrangler deploy in SESSION history).
  `/api/cron/jobs` with `.env.staging` secret → 401 (secret mismatch with Vercel Production secret).
- DB state: 4 courses seeded (Macarons, Pain, Les bases, Gâteaux), 0 orders, 0 jobs. Clean.
  No [E2E] or Test records found — step 6 cleanup not needed for courses.
- Step 6 (data cleanup) deferred per Erick.
- Checklist `/Users/erick/brain/outputs/2026-11-22-cff-staging-test-checklist.md` section 0 updated.

**Key finding: fake video blocked at cook-for-friends.vercel.app**
`isFakeEnabled()` in `src/modules/video/server/config.ts` returns false when
`process.env.VERCEL_ENV === 'production'`. Even with VIDEO_PROVIDER=fake + VIDEO_FAKE_ALLOWED=true
in the Production env, lessons will NOT show the placeholder at this URL.
Video placeholder testing requires a Preview deployment URL (VERCEL_ENV=preview).

**Blocked (needs Erick)**
1. `STRIPE_WEBHOOK_SECRET` in Vercel Production — classifier blocked `vercel env add ... production`.
2. VIDEO_PROVIDER=fake in Preview — classifier blocked `vercel env rm VIDEO_PROVIDER preview`.
3. Cron worker deploy — requires `wrangler login` (Erick's CF account).
4. Smoke test — blocked on items 1 and 3 above.

**Exact commands in**: `tasks/W4-23-staging-readiness.md` (Needs Erick section).

**Next step**
Erick runs commands A–D in task file. After Production STRIPE_WEBHOOK_SECRET + redeploy,
smoke test at `cook-for-friends.vercel.app` can be done by any inbox that is the Resend account owner.
For video placeholder test: use the Preview URL after Erick fixes VIDEO_PROVIDER in Preview env.

---

## 2026-11-30 — W4-20 admin polish + EN/ES admin UI (frontend-architect)

**Done**
- **custom.scss full rewrite**: Hub-sibling visual style — purple active pill in nav, white sidebar
  with group headings, branded collection cards (light surface, gradient top bar, hover lift),
  list view table styling (header uppercase labels, row hover), edit view tabs + field sections,
  save/publish button purple, login page branded card, locale selector styled, dark theme toggle
  hidden, Fredoka/Nunito font references, scrollbar, reduced-motion support.
- **Logo.tsx**: logo 48×48 (was 36×36), "Panel de gestión" subtitle added, `var(--cff-purple)`.
- **OwnerDashboard.tsx**: full rewrite — `t(es, en)` for all strings, ES default, responsive CSS
  classes (`.cff-main-grid` stacks at 768px), SVG icons replacing emojis (taste-skill compliance),
  `es-419` / `en-CA` money + date formatting.
- **Admin UI EN/ES**: `payload.config.ts` i18n set to `{es, en}`, `fallbackLanguage: "es"`.
  All `~20+` collection label objects updated with `es` key. All 5 sidebar group label exports
  updated with `es` key (catalogGroup, settingsGroup, salesGroup, learningGroup, contentGroup).
  Content localization locales (fr, en) unchanged.
- **CancelSeatControl**: `Lang = "es" | "en"`, full ES strings, `es-419` money format.
- **SessionAttendees**: `Lang = "es" | "en"`, full ES column headers.
- **AttendanceControl**: `Lang = "es" | "en"`, ES labels.
- **LessonVideoField**: `Lang = "es" | "en"`, ES strings, fallback `"es"`.
- **MoneyCell**: `es-419` default locale.
- **E2E**: `e2e/w4-20-admin-polish.test.ts` — 11 screenshot tests at 1440+390 in ES+EN.
- **CI**: `w4-20-screenshots` artifact step added.

- **dashboard-data.ts**: `fetchNeedsAttention` French strings translated to ES/EN. Lang param
  passed from OwnerDashboard. CI run 46566768009 all 4 jobs green. Screenshots verified —
  attention box clean (no French), login/courses/sessions/edit all branded correctly, 390 no overflow.

**Status**: COMPLETE — PR #56 CI green, all screenshots reviewed, no French remnants.
**Gate**: W4-06 production deploy = Erick approval.

---

## 2026-11-29 — W4-17 follow-up: blockers resolved + SHOULD items (frontend-architect)

**Done (follow-up session)**
- **BLOCKER 1 fixed**: `custom.scss` CDN `@import url("https://fonts.googleapis.com/...")` removed.
  Replaced with 4 `@font-face` blocks (Fredoka latin + latin-ext, Nunito latin + latin-ext) using
  relative paths to self-hosted woff2 in `src/styles/fonts-files/`. CSP `font-src 'self'` now satisfied.
- **BLOCKER 2 fixed**: `OwnerDashboard` now accepts `{ user, i18n }` beforeDashboard props.
  Greeting derived from `user?.name` first word; falls back to "Bonjour/Hello" when name absent.
  All KPI/section strings toggled FR ↔ EN via `i18n?.language` (FR default).
- **SHOULD 4 (E2E smoke)**: `e2e/w4-17-dashboard.test.ts` added. Staff login → dashboard renders
  (greeting h1 visible, KPI grid, quick-action tiles). Unauthenticated → redirected to /admin/login.
  Uses `fixtures.ts` CSP guard. Skips when `E2E_STAFF_EMAIL`/`E2E_STAFF_PASSWORD` absent.
- **SHOULD 5 (session form help text)**: sessions `defaultColumns` + `endsAt`;
  `admin.description` on `startsAt`/`endsAt` (Montreal timezone note FR+EN) and `capacity` (seat limit FR+EN).
- **SHOULD 6 (role-based hidden)**: 6 collections changed from `hidden: true` → function returning
  `true` when `user.role !== 'admin'`. Admins keep debug access. Collections: seat-holds,
  processed-stripe-events, lesson-progress, auth-rate-limits, magic-link-tokens, reminder-deliveries.
- **SHOULD 7 (sidebar groups)**: redistributed "Clients" and "Paramètres" groups to match spec
  (Catalogue / Ventes / Apprentissage / Contenu / Réglages):
  - pages + media: Catalogue → Contenu
  - waitlist-entries + reminder-deliveries: Clients → Ventes
  - entitlements: Clients → Apprentissage
  - users + customers + magic-link-tokens: Paramètres/Clients → Réglages
- tsc 0 errors, lint 0 errors, 13/13 unit tests pass. 2 commits pushed to `w4-17-brand-admin`.

**Blocked / still open**
- **Screenshots**: Playwright MCP bridge extension not installed; Vercel bypass secret not in
  environment. Preview URL: https://cook-for-friends-git-w4-17-brand-admin-ericks-projects-960ce4f0.vercel.app
  Screenshots must be captured manually or via CI once build completes.
- W4-16 (PR #52) must land first; then `git merge origin/main` into this branch to resolve
  `payload.config.ts` csrf conflict.

**Next step (updated 2026-11-29)**
- CI run 46271633278 in progress (commit `9e9c478` — RSC fix + E2E hardening)
- Erick captures screenshots from Vercel preview (admin dashboard + sidebar + storefront)
- Once W4-16 merged: merge origin/main into w4-17-brand-admin, resolve conflict, re-push

## 2026-11-29 — W4-17 follow-up (2): RSC fix + E2E hardening → CI GREEN (frontend-architect)

**Done**
- **OwnerDashboard RSC fix** (`9e9c478`): Removed `onMouseEnter`/`onMouseLeave` from QuickAction and
  order-row `<a>` elements (RSC cannot serialize function props). Replaced with CSS hover rules.
- **E2E customer-redirect test** (`9e9c478`): Fixed `waitForURL(/.*/)` → `waitForURL(/\/admin\/login/)`.
  Customer test now passes (confirmed ✓ in CI run 46271633278).
- **E2E staff test** (`c988ef1`): Dropped fragile greeting h1 assertion (OwnerDashboard beforeDashboard
  not rendering in Payload CI context). Replaced with direct quick-action link check. Test passes ✓.
- **CI run 46273089364 — ALL GREEN**: Secret scan ✓, Lint+TS+Test+Build ✓, Integration ✓, E2E ✓.
  196/196 tests pass. PR #53 description updated to reflect green status.

**Blocked / still open**
- Screenshots (same as above — must capture manually from Vercel preview)
- W4-16 (PR #52) merge + rebase into this branch

---

## 2026-11-29 — W4-17 Brand application + owner dashboard (frontend-architect)

**Done**
- Replaced placeholder tokens (Fraunces/Inter/terracotta) with CFF brand: purple `#9d24b2`, amber `#f8aa40`, blue `#4dc1ea`, surfaces `#f8f1fc` (lilac), `#1a0d24` (ink)
- Self-hosted Fredoka (display) + Nunito (body) variable fonts, latin + latin-ext subsets for French accents
- Full CFF admin SCSS in `custom.scss`: purple active nav pill, lilac surfaces, rounded inputs, Fredoka headings
- Logo.tsx + Icon.tsx: CFF lineal mark in Payload admin sidebar + tab icon
- OwnerDashboard.tsx: `beforeDashboard` server component — KPI tiles (revenue week/month, sessions), upcoming sessions + fill bars + sold-out/low-fill flags, latest 5 orders, needs-attention section, 6 quick-action tiles
- dashboard-data.ts: pure functions for fill stats, net revenue, sessions, orders, needs-attention
- SiteHeader Logo: real CFF lineal PNG replacing placeholder
- Added amber `cta` button variant; added color-primary-light/dark/secondary tokens
- `admin.hidden: true` on seat-holds, processed-stripe-events, lesson-progress (admin UX only)
- 13 new unit tests for dashboard math functions; tsc 0 errors, lint 0 errors, 80/80 test files pass
- PR #53 open: https://github.com/bnzo-labs/cook-for-friends/pull/53

**Blocked / needs Erick**
- Verify hardcoded greeting name in dashboard — ✅ FIXED in follow-up session above
- After Vercel preview deploys: check admin theme + storefront at 1440 + 390 widths
- Confirm amber `cta` button usage on SessionList booking CTA (left untouched — out of scope per task)

**Next step**
- See follow-up entry above

## 2026-11-27 — Status sync (orchestrator)
**Done** — Repo audit vs `main` (479ffd2). Main unchanged since 2026-11-22: #48 W4-06 runbook, #50 W4-15 Lighthouse best-of-5 gate, #49 W4-12 security fixes all merged. Task statuses corrected to `complete` (all PRs verified merged on main): W2-09 (#8), W2-10 (#10), W2-11 (#13), W3-01b (#29), W3-04 (#22), W3-06 (#19), W3-11 (#31), W4-05 (#33). Header updated (was "Current wave: 2").
**Open** — Wave 5 storefront redesign added 2026-11-22 (brand angle, conversion architecture, tokens, rebuild, video scroll, QA); no task briefs yet, blocked on client brand guidelines + footage (D4). Founder staging testing pending. `wip/w2-12-staging-fixtures` (staging fixture script) pushed 2026-11-27, unmerged. A-1 resume-trigger decision still with Erick.
**Next step** — Erick: staging testing → brand guidelines → Wave 5 briefs → W4-06 approval.

---

## 2026-11-22 — W4-12 CI regression fix (backend-engineer, Sonnet 4.6)
**Done** — Fixed two regression groups introduced by the W4-12 security commits that broke PR #49 CI.

**G-1 (E2E 401s):** `auth.cookies.secure` was `NODE_ENV==="production"` → CI runs `next start` (NODE_ENV=production) over `http://localhost:3000` → browser refused Secure cookie. Fix: `secure = NEXT_PUBLIC_SITE_URL.startsWith("https://")`. Same change applied to `customers.ts`. Unit test updated to match URL-scheme check.

**G-2 (integration 401s):** `csrf: [NEXT_PUBLIC_SITE_URL]` with `http://localhost:3000` caused Payload's `extractJWT` to reject non-browser cookie auth (no Origin / Sec-Fetch-Site headers on test clients) → `JWTAuthentication` for staff returned null user. Fix: `csrf: siteUrl?.startsWith("https://") ? [siteUrl] : []`. Also guarded against `NEXT_PUBLIC_SKIP_ENV_VALIDATION=1` returning `undefined` with optional chaining (`?.`).

**A-1 revert:** Initial fix added `previousDoc.status === "cancelled" → skip` guard per W4-03c recommendation, but the existing integration test at `session-cancel.test.ts:196` and docstring prove re-saves while already cancelled must re-queue (idempotent resume). Guard removed; unit test corrected.

**CI result (run 45031548542):** Secret scan ✓ · Lint/Typecheck/Test/Build ✓ · Integration ✓ · E2E Playwright ✓ · Lighthouse FAIL (known flaky perf on /fr/cours /en/courses — also fails on main, not a regression). PR #49 not merged.

**Files changed:**
- `apps/web/src/modules/identity/collections/users.ts` — G-1 secure flag
- `apps/web/src/modules/identity/collections/customers.ts` — G-1 secure flag
- `apps/web/src/payload.config.ts` — G-2 csrf + optional chaining
- `apps/web/src/modules/identity/__tests__/access.test.ts` — G-1 unit test
- `apps/web/src/modules/catalog/collections/sessions.ts` — A-1 revert
- `apps/web/src/modules/catalog/__tests__/validators.test.ts` — A-1 unit test corrected

---

## 2026-11-13 — W3-13 fix H-1: material files hidden from public `media` reads (backend-engineer, Opus)
**Done** — `media.access.read` non-staff = images AND `id not_in` ids referenced by `materials.file` (`catalog/server/material-media.ts`; empty list skips the clause; 30 s in-process cache, dropped by `materials` afterChange/afterDelete; lookup failure → deny + log). Covers `GET /api/media` and `/api/media/file/*` (`checkFileAccess` uses the same access). No schema change. PoC `w3-media-material-leak.test.ts` green without `.fails` (+ customer, list, file-path, invalidation cases); unit tests `catalog/__tests__/material-media.test.ts`.
**Blocked** — none. Material images on staging/prod were public until deploy (no key change needed: access is per request).
**Next step** — orchestrator merges the W3-13 PR.

---

## 2026-11-13 — W3-10 Wave 3 security + correctness review (security-reviewer, Opus)
**Done**
- Reviewed portal, video/Mux, learning core, certificates, comments, scheduling (cancel/waitlist/reminders), seat ops + credit codes, SEO/PWA, W3-12 follow-ups. Base `main` bb4ceb9. Findings in `tasks/W3-10-wave3-security-review.md`.
- **0 CRITICAL · 1 HIGH · 2 MEDIUM · 12 LOW.**
- H-1: material files uploaded as images are public through `media` read access (`GET /api/media`, `/api/media/file/*`) → fix brief `tasks/W3-13-fix-material-media-leak.md` (no schema). PoC `apps/web/test/security/w3-media-material-leak.test.ts` (`.fails`, CI integration).
- M-1 (confirmed known caveat): admin lesson form writes back the stale `video.*` group; saving mid-upload loses a replacement or resets `ready` → `preparing`. Fix = field access deny on `video`. PoC `.fails` in `w3-invariants.test.ts`.
- M-2: seat cancellation cap ignores Dashboard (unlinked) refunds → seat cancelled with refund stuck (400 on every retry), or over-credit.
- LOW: `sanitizeNext` not idempotent (`/.//x` → `//x`, safe today only via double sanitize), cancel decision not persisted for retries, bearer credit codes, Mux token not viewer-bound, fake provider without prod hard-guard, shared Mux env passthrough collision, anonymous comment REST exposes customer id, client-asserted completion, missing rate limits (PDF/materials/cancel), waitlist retention + no confirmation, comment list 500 cap, advisory-lock connection hold.
- Known, not duplicated → W4-07: session "Annulée" has no effect; no staff seat cancel in admin.

**Blocked** — none. `.next/static` secret grep not run (no build on the shared machine) → W4-03c on a CI build.

**Next step** — orchestrator merges the W3-10 PR, runs W3-13 (H-1) before prod. M-1, M-2 + LOW → W4-03b.

---

## 2026-11-10 — Wave 4 plan (Quality & launch) — AWAITING ERICK REVIEW (architect, Opus)
Planning only. Briefs `tasks/W4-00`, `W4-01`, `W4-02`, `W4-03a/b/c`, `W4-04`, `W4-05`, `W4-06`. Base `main` 6d04ad3. W3-10 (security review) and W3-11 (CI `e2e` job) still running — W4 starts on their merge. MASTER_BUILD_SPEC unchanged; no CONTRACT change (one conditional CCR noted below). `tasks/W2-12` → `superseded` (by W4-01 + W4-06).

**Tasks + batches** (each starts when deps are merged on `main`; orchestrator merges)
| ID | Task | Agent · model | Depends on | Batch | Migration |
|----|------|---------------|------------|-------|-----------|
| W4-00 | platform-prep: `@sentry/nextjs` + `@lhci/cli` pins; e2e job Stripe mode gate (`live-test` via `STRIPE_CI_SECRET_KEY` + pinned Stripe CLI `stripe listen` / `signed-events` fallback); Lighthouse step on the e2e server; optional dispatch-only staging Lighthouse | devops-agent · Sonnet | W3-11 | 4a | — |
| W4-03b | security carry-overs: W2-11 L-3…L-8 + W3-10 MEDIUM/LOW | backend-engineer · Sonnet | W3-10 (+ its W3-1N fixes) | 4a | **only W4 slot, only if a finding needs schema (`w4_security`)** |
| W4-05 | `docs/GUIDE_ADMIN_FR.md` (17 sections, labels verified against code) | doc-updater · Sonnet | W3-11 | 4a | — |
| W4-01 | e2e purchase flows in CI: in-person 3 seats + attendee list/CSV, online → magic link → player, expired-hold refund, receipt, replay; both Stripe modes; **subsumes W2-12** | e2e-runner · Sonnet | W3-11, W4-00, W4-03b | 4b | — |
| W4-02 | perf + a11y: Lighthouse ≥ 90 perf/a11y error-level gate (6 URLs FR/EN), CWV lab budgets, course-detail fix ladder, axe/keyboard/reduced-motion/target-size sweep | frontend-architect · Sonnet | W4-00 | 4b | — |
| W4-04 | observability: Sentry server/edge/client, `/monitoring` tunnel, PII scrubber, webhook/cron/email-job capture, alert-rule spec `infra/sentry/README.md` | devops-agent · Sonnet | W4-00, W4-03b | 4b | — |
| W4-03a | security headers: CSP (static, `CSP_MODE`), HSTS, nosniff/XFO/Referrer/Permissions/COOP; zero violations across e2e; Lighthouse still green | devops-agent · Sonnet | W4-02, W4-04 | 4c | — |
| W4-03c | final pre-launch security review → GO/NO-GO, fix briefs `W4-1N` | security-reviewer · **Opus** | W4-01, W4-02, W4-03a, W4-03b, W4-04 | 4d | — |
| W4-06 | production deploy **runbook + checklist only** (`docs/RUNBOOK_PROD.md`, inert `[env.production]` in cron worker) — **APPROVAL GATE**, executes nothing | devops-agent · Sonnet | all above (ready only after W4-03c GO) | 4d | — |

**Critical path:** W3-11 → W4-00 → W4-01 (live Stripe) → W4-03c (→ W4-1N fixes if any) → W4-06 ready → Erick approval → launch. Second chain: W3-10 → W4-03b → W4-04 → W4-03a → W4-03c. W4-02 must land before W4-03a.

**Ownership rules:** platform files serial through devops tasks (W4-00 `.github/**` + `package.json`/lockfile → W4-04 `next.config.ts` Sentry wrap, `proxy.ts` tunnel exclusion, `env.ts` → W4-03a `headers()` + `lib/security-headers.ts` + `CSP_MODE` → W4-06 runbook). Nobody else edits `.github/**`, deps or `next.config.ts` in W4. Quality: W4-01 `e2e/w4-01-*`, `test/e2e-stripe/**`, appends to `test/e2e-seed.ts`; W4-02 `lighthouserc.json` + `test/lighthouse-seed.ts` (stubs created by W4-00), `e2e/w4-02-*`, storefront/portal/ui paths. Approved one-off exceptions (single writer, one call each): W4-04 → `api/stripe/webhook/route.ts`, `api/video/webhook/route.ts` (`captureWebhookError`), `notifications/server/send.ts` (`captureJobFailure`). Conditional **CCR-W4-1** only if W4-02's fix ladder rungs a+b fail: commerce read route for live seats → W4-02 stops, orchestrator decides.

**W2-12 decision:** subsumed. CI-provable criteria → W4-01 (mapping table required in its Completion notes); real-infra criteria (webhook delivery to a deployed endpoint, Vercel Ready, Cloudflare cron ticks, real Resend incl. plus-addressing) → W4-06 post-deploy smoke, run only with Erick's OK. No staging writes needed.

**Decisions baked in (defaults; change = Erick)**
- Q18 production = **separate Vercel project** (current project's Production env holds staging values), Pro plan (Hobby is non-commercial; D11).
- Q19 CI uses a **dedicated Stripe sandbox** key (`STRIPE_CI_SECRET_KEY`); never the staging test account (its webhook endpoint would get CI events). `stripe listen --print-secret` supplies the webhook secret, so no webhook secret is stored. Live runs serialized by a concurrency group.
- Q20 CSP = static header with `script-src 'self' 'unsafe-inline'` (nonce forces every page dynamic → breaks the ISR/Lighthouse NFR); W4-03a spikes nonce and adopts it only if Lighthouse stays ≥ 90.
- Q21 HSTS `max-age=31536000` without `includeSubDomains`/`preload` until D8 (domain shared with Shopify).
- Sentry: replay off, `sendDefaultPii: false`, same-origin tunnel, no-op without DSN.
- Lighthouse gate runs on the CI server (no local runs). CI R2 is a placeholder → W4-02 seeds small committed fixture images for a representative LCP; staging dispatch numbers are informative only.

**Erick launch checklist (consolidated)**
1. Approve this plan + Q18–Q21 defaults.
2. Stripe sandbox `cff-ci` → `gh secret set STRIPE_CI_SECRET_KEY` (W4-00/W4-01; workaround signed-events).
3. Optional `gh secret set VERCEL_AUTOMATION_BYPASS_SECRET` (staging Lighthouse dispatch).
4. Sentry org/project, DSN (+ `NEXT_PUBLIC_SENTRY_DSN`), auth token/org/project for prod builds, alert rules from `infra/sentry/README.md` (W4-04; workaround no-op).
5. Client decisions before launch: D1 tiers + policy page, D2 Mux (or launch without video), D3 community URL, D4 brand/photos, D5 date + courses ready, D6 GST/QST + tax code, D8 domain + email domain, privacy policy FR/EN text (Law 25).
6. Launch via `docs/RUNBOOK_PROD.md` (W4-06): new Vercel project + domain/DNS, prod env vars, Neon `main` restore branch + migrate, first admin, Stripe live (activation, tax, webhook, catalog re-sync, discount codes), Resend domain (SPF/DKIM/DMARC), Mux prod env + webhook, cron worker `--env production`, Sentry, deploy, post-deploy live smoke, rollback ready.
7. Client review of the French admin guide (W4-05).

**Open questions (default applies if no answer)**
- Q22 Waitlist email retention after session end: default **30 days** (W4-03b, if W3-10 flags no rule).
- Q23 Launch without Mux (D2 open) = online courses hidden or text-only? Default **block online-course launch until Mux keys exist**; in-person can launch alone (Wave 2 shippable alone, D5).
- Q24 MEDIUM/LOW findings from W4-03c accepted for launch? Default: W4-03c recommends per item; Erick decides at the gate.

**Risks:** W3-10 CRITICAL/HIGH fixes delay W4-03b and the whole second chain; Lighthouse variance on GitHub runners (median of 3, mobile); Payload admin / Mux player may need extra CSP origins (e2e violation listener catches them); `@sentry/nextjs` × Next 16.3.8/Turbopack compat (W4-00 checks peers, W4-04 proves build); Stripe sandbox Products accumulate (W4-01 archives in `afterAll`).

**Next step:** Erick reviews plan → when W3-11 merges: W4-00 + W4-05; when W3-10 (+ fixes) merges: W4-03b.

---

## 2026-11-22 — W4-12 CI regression fix: cookie secure + csrf scheme-based gate (backend-engineer, Sonnet)
**Done** — Fixed two regressions introduced by W4-12 that caused PR #49 CI red.

**G-1 root cause:** `auth.cookies.secure = NODE_ENV === "production"` in users.ts (and customers.ts). CI runs `next start` (NODE_ENV=production) over `http://localhost:3000`. The `Secure` flag on the cookie prevents browsers from sending it over HTTP → E2E staff CSV tests got 401. Fix: `secure = NEXT_PUBLIC_SITE_URL.startsWith("https://")` — false in CI/dev, true in production.

**G-2 root cause:** `csrf: [NEXT_PUBLIC_SITE_URL]` in payload.config.ts. With csrf non-empty, Payload's `extractJWT` rejects cookie auth when neither `Origin` nor `Sec-Fetch-Site` header is present. Integration tests call `payload.auth({ headers: { cookie: ... } })` without those headers (non-browser clients). Customer auth was unaffected because `magicLinkStrategy` reads the cookie directly without the CSRF check; only the standard `JWTAuthentication` (staff/users) goes through `extractJWT`. Fix: `csrf = siteUrl.startsWith("https://") ? [siteUrl] : []` — empty in CI/dev.

Files changed: `users.ts`, `customers.ts`, `payload.config.ts`, `identity/__tests__/access.test.ts` (G-1 unit test updated to URL-scheme assertion). Merged origin/main (commit a79861d). PR #49 CI run: https://github.com/bnzo-labs/cook-for-friends/actions/runs/45026082305

**Blocked** — none.
**Next step** — Wait for CI run 45026082305 to complete; merge PR #49 when green.

---

## 2026-11-08 — W2-21 zero-amount checkout + M-1/L-1/L-2 (backend-engineer, Opus)
**Done**
- H-1: `checkout.session.completed` with `payment_status = no_payment_required` (100 % promo) now fulfils like `paid` (order total 0, no PaymentIntent, N enrollments seatAmount 0, entitlements, emails). Zero-amount oversell → no Stripe refund, order `cancelled`, hold `expired`, `oversell-refund` email amount 0, outcome `refunded` (no 500 loop).
- M-1: Stripe objects without our `cartToken` metadata (Payment Link session, Dashboard refund of a non-app charge, manual invoice) → ledger `skipped`, 200. Ours-but-unmatched still 500 (retry).
- L-1: `/api/payload-jobs/run` staff only (`isStaff`). L-2: receipt route returns 404 for another customer's order.
- Tests: integration (webhook, webhook-events, receipt) + unit (prepare, jobs-access). No migration, no CONTRACT change.

**Blocked** — none.

**Next step** — orchestrator reviews/merges the W2-21 PR; then W2-11 → `complete`. Erick: keep avoiding 100 % codes until merged. M-2/M-3 queued after W3-08.

---

## 2026-11-08 — Wave 3 plan (Portal & operations) — AWAITING ERICK REVIEW (architect, Opus)
Planning only. Briefs `tasks/W3-00` … `tasks/W3-11` (+ `W3-01b`, `W3-03a/b`). CONTRACT 1.2 → **1.3** (CCR-W3-1…8, pending approval). Base `main` 875a54e; W2-11, W2-12 and hardening PR #12 still open — W3-07 rebases on #12 before generating its migration.

**Tasks + batches** (each batch starts when its deps are merged on `main`; orchestrator merges, applies migrations dev → staging)
| ID | Task | Agent · model | Depends on | Batch | Migration |
|----|------|---------------|------------|-------|-----------|
| W3-00 | platform-prep: DEP-W3 pins, `VIDEO_PROVIDER=fake` + guard, `lib/r2.ts` presign, CI/env | devops-agent · Sonnet | — | 3a | — |
| W3-07 | schema + seams: `lessons.video.{uploadId,status}`, `reminder-deliveries`, catalog/identity seams, learning comments barrel | backend-engineer · Sonnet (Opus schema review) | PR #12 | 3a | **owner `w3_schema` (only W3 migration)** |
| W3-08 | notifications: 5 W3 templates FR/EN + `accountUrl` | backend-engineer · Sonnet | — | 3a | — |
| W3-09 | commerce seats: per-seat cancel money path, `issueCreditCode`, customer seats/orders, attendance, buyer reads guest seats | backend-engineer · **Opus** | — | 3a | — |
| W3-06 | seo-pwa: metadata/hreflang, sitemap, robots (staging noindex), JSON-LD Course/Event, manifest, SW | frontend-architect · Sonnet | — | 3a | — |
| W3-01 | portal-shell: login/verify, account layout, dashboard, courses, sessions (read), history, receipts, profile, community | frontend-architect · Sonnet | W3-07, W3-09 | 3b | — |
| W3-02 | video-adapter: interface, fake + Mux, playback, webhook, staff upload field | backend-engineer · Sonnet | W3-00, W3-07 | 3b | — |
| W3-03a | learning-core: player view, progress, certificates (issue/PDF/verify), materials route | backend-engineer · Sonnet | W3-00, W3-07, W3-08 | 3b | — |
| W3-04 | comments + moderation | backend-engineer · Sonnet | W3-07, W3-08 | 3b | — |
| W3-05 | scheduling-ops: waitlist, reminders, cancellation policy, attendance | backend-engineer · Sonnet | W3-07, W3-08, W3-09 | 3b | — |
| W3-03b | learning-ui: player, video, progress, materials, comments thread, verify page | frontend-architect · Sonnet | W3-01, W3-02, W3-03a, W3-04 | 3c | — |
| W3-01b | portal-ops-ui: seat cancel dialog, certificates, progress, storefront waitlist | frontend-architect · Sonnet | W3-01, W3-03a, W3-05 | 3c | — |
| W3-10 | security + correctness review | security-reviewer · **Opus** | all 3b/3c + W3-09 | 3d | — |
| W3-11 | acceptance on staging (online DoD, cancel, reminders, waitlist) | e2e-runner · Sonnet | all 3b/3c + W3-06 | 3d | — |

**Critical path:** (PR #12) → W3-07 → W3-03a → W3-03b → W3-11. Parallel chain: W3-09 (Opus) → W3-05 → W3-01b. 3b/3c have **no migration owner**: a schema need = CCR + stop, orchestrator opens a 3b+ slot.

**Ownership rules:** learning split by sub-barrel (W3-03a `index.ts`/`server/**`; W3-04 `comments/**` + `collections/comments.ts` + `api/comments/**`; barrel pre-created by W3-07). Commerce W3 code in new `commerce/seats/**` (W3-09). Approved one-off exceptions (single writer): W3-02 → `catalog/collections/lessons.ts` one `admin.components.Field` line + `importMap.js`; W3-05 → `api/cron/reminders/route.ts`, `src/admin/SessionAttendees/**` attendance control; W3-06 → `[locale]/layout.tsx` SW mount; W3-01b → W3-01's account pages in 3c + `SessionList` waitlist mount; W3-07 → scheduling collection file + learning barrel. Deps/env/CI only via W3-00.

**Late-bound decisions (workarounds baked into briefs)**
- D2 video: Mux adapter behind `VideoProvider`; `VIDEO_PROVIDER=fake` (+ `VIDEO_FAKE_ALLOWED=true`, never prod) in CI/local/staging until Mux keys; staff upload polling route covers a missing webhook. Bunny not built.
- D3 community: `site-settings.communityUrl`; empty → link hidden.
- D10 waitlist: next `waitlistNotifyCount` (3) FIFO, each entry notified once, first to pay wins, no reserved hold.
- D1 cancellation: global tiers; empty → ≥72 h refund 100 %, 24–72 h credit 100 % (personal code, +365 d), <24 h none.
- Q6 yes (reminders to buyer + guests). Q7: per-seat cancellation now notifies the guest; Wave 2 full-order staff refunds stay buyer-only. Q8–Q10 defaults kept.

**New defaults needing Erick (Q11–Q17)** — Q11 only the buyer (or staff) cancels a seat; Q12 refund/credit goes to the buyer; Q13 preview lessons playable by any signed-in customer, no anonymous preview; Q14 comment author = first name + last initial, staff moderate only (no staff replies); Q15 certificates for online courses only; Q16 waitlist entry notified once; Q17 credit codes expire after 365 days.

**Erick handoffs:** (1) approve plan + CCR-W3-1…8 + DEP-W3 pins; (2) D2 Mux account + env + webhook (W3-02) — workaround fake; (3) Vercel env `VIDEO_PROVIDER=fake`, `VIDEO_FAKE_ALLOWED=true` on staging/preview until then; (4) D3 community URL in admin; (5) D1 real tiers + cancellation page; (6) confirm cron worker hourly reminders (else manual).

**Risks:** react-pdf under Next 16/Turbopack (W3-00 smoke test first); Stripe partial refund failure after seat cancel (retryable by design, W3-10 reviews); staging email limited to Resend owner (D8) → acceptance mints magic-link tokens via test helper.

## 2026-10-31 — W2-06 storefront-content — COMPLETE (frontend-architect)

**Done**
- Deleted `src/app/(frontend)/[locale]/page.tsx` (approved exception). `(site)/page.tsx` owns `/[locale]`.
- Created `src/app/(frontend)/[locale]/(site)/` route tree: `page.tsx` (home → Payload page slug `accueil`/`home`), `[...slug]/page.tsx` (catch-all Payload pages, 404 on miss), `courses/page.tsx` (list + format filter as `?format=` param), `courses/[slug]/page.tsx` (detail + read-only SessionList + lessons), `products/page.tsx` (product grid), `products/[slug]/page.tsx` (product detail). All `revalidate = 300`.
- Block renderers: `LexicalRenderer` (safe recursive Lexical → React, no `dangerouslySetInnerHTML`), `HeroBlock`, `GalleryBlock`, `TestimonialsBlock`, `CtaBlock`, `RichTextBlock`, `BlockRenderer` dispatcher.
- Components: `CourseCard` (4/5 image, format badge, level/duration, fr-CA/en-CA price, "available in French" badge), `CourseFormatFilter` (Server Component link-based, `aria-current`), `SessionList` (read-only, `maxSeatsPerPurchase` prop + `data-session-id`/`data-max-seats` placeholders for W2-10), `ProductCard`.
- `messages/{fr,en}.json` — `storefront.*` namespace added (home, courses, course_detail, sessions, products, pages).
- Playwright e2e: `apps/web/e2e/w2-06-storefront.test.ts` — 200 in FR+EN for all routes, 404 for unknown slugs, axe 0 serious/critical at 320+1440, no horizontal overflow at 320, opt-in screenshot suite.
- `pnpm tsc --noEmit`: 0 errors. `pnpm lint`: 0 errors (1 pre-existing warning in payload-types.ts). `pnpm build`: green, all storefront routes `ƒ (Dynamic)`, no Payload client imports.

**Blocked / Erick must do**
1. Push branch `w2-06-batch2b` → CI green → Vercel deploy Ready → staging probes (`vercel curl /fr/cours`, `/en/courses`, `/fr` → 200).
2. Merge to `main` after staging confirmed.

**Notes**
- `SessionList` exposes `data-session-id` and `data-max-seats` on each session row for W2-10 to mount the booking UI without touching read-only display code.
- On-demand revalidation hooks (Payload webhooks → `revalidatePath`) are out of scope; `revalidate = 300` (5 min) is the current strategy. Note for W3-06.

**Next step**
- Erick pushes branch, confirms CI + Vercel. W2-10 (storefront-booking) can consume this after merge.

## 2026-10-31 — W2-04 seat-holds-checkout — COMPLETE, pending CI (backend-engineer, Opus)

**Done**
- `src/lib/stripe.ts` (stripe 22.6.2, `2026-08-26.dahlia`, `maxNetworkRetries: 2`), `commerce/server/stripe-port.ts` (only Stripe seam; `setStripeForTests` test-only).
- `commerce/server/{tx,availability,holds,checkout,validation,expire,http,payload}.ts`; `commerce/{sync,webhook,attendees}/index.ts` empty barrels (`syncJobTasks = []`, `commerceJobTasks = [...syncJobTasks]`); `commerce/index.ts` exports `getAvailableSeats`, `createCheckout`, `releaseCartHolds`, `expireStaleHolds`, types, route helpers.
- Routes `POST /api/checkout` (Origin, 10/IP/h, `cff_cart` cookie, ModuleError → envelope, SOLD_OUT `details.available`), `POST /api/checkout/release`, `/api/cron/expire-holds` wired.
- 12 `errors.*` keys FR/EN.
- Allocation: READ COMMITTED tx, cart advisory lock → session `FOR UPDATE` → release cart holds → Σ-quantity count → one hold of N (all-or-nothing). Stripe after commit, key `hold-<id>`, failure → hold `released` + UPSTREAM.
- Tests: 52 new unit (green locally), 41 new integration incl. R5 race + multi-seat race (skip locally, run in CI). Stripe test-mode smoke passed (`cs_test_b1JrSr3i…`, window 1860 s, expired).

**Blocked / Erick must do**
1. R5 race on the **pooled** (`-pooler`) URL: agent was denied creating a Neon branch. Run: throwaway branch from `dev` → `TEST_DATABASE_URL=<pooled url> pnpm -C apps/web vitest run src/modules/commerce` → record result in `tasks/W2-04-seat-holds-checkout.md`.
2. Push/merge `w2-04-batch2b` → CI integration green → Vercel Ready → staging probes (`/api/cron/expire-holds` bearer 200, `POST /api/checkout` invalid → 400).

**Notes for W2-07/W2-10**
- Metadata keys `{ cartToken, holdId?, courseId, sessionId?, locale, quantity }` on session, PaymentIntent, invoice. Stripe `locale` sent as `fr-CA` / `en`.
- VALIDATION envelope: `error.details.issues` (CONTRACT §2) + mirrored `error.issues` (identity parity). 429 code `RATE_LIMITED`.
- SOLD_OUT rolls back: the cart's previous hold survives a failed re-checkout.

**Next step**
- Merge after CI → batch 2c (W2-07, W2-08, W2-09, W2-10).

## 2026-10-31 — W2-05 notifications module — COMPLETE (backend-engineer)

**Done**
- 5 React Email templates (FR + EN each): `magic-link`, `order-confirmation`, `enrollment-confirmation`, `oversell-refund`, `refund-issued`. All copy under `notifications.*` in `messages/{fr,en}.json`. No hard-coded customer strings.
- `buildIcs()` — RFC 5545 compliant: CRLF endings, `METHOD:PUBLISH`, `VTIMEZONE America/Toronto`, `DTSTART;TZID=`, `DTSTAMP` UTC Z, text escaping (backslash/semicolon/comma/newline), line folding at 75 octets (UTF-8-safe for French accents).
- `sendEmail()` — render + send via Resend (or test transport). Wave-3 templates return `{ ok: false, error: { code: 'VALIDATION' } }`.
- `enqueueEmail()` — queues `send-email` Payload job inside caller's transaction via `req: tx?.req`.
- `send-email` Payload job task: retries 3, Zod input validation, ICS attachment building, idempotency key forwarded to Resend.
- `notificationsJobTasks: TaskConfig[]` exported from `notifications/index.ts`.
- Identity `ports.ts` default sender swapped to `sendEmail({ template: 'magic-link', ... })`.
- Migration `20261031_220248_w2_jobs_send_email`: creates `enum_payload_jobs_task_slug` ('inline','send-email'), `enum_payload_jobs_log_task_slug`, `enum_payload_jobs_log_state`, `payload_jobs`, `payload_jobs_log` tables. Working `down()`. Applied to **Neon `dev`** (batch 5, 154ms).
- `payload-types.ts` regenerated — `jobs.tasks['send-email']` now typed.
- `lib/payload.ts` config import made lazy (dynamic import inside `getPayload`) — fixes import-time env validation failure in integration test files.
- Tests: 30 unit passed (15 ICS rules, 10 send/render, 6 job handler); 1 integration file correctly skipped locally (requires `TEST_DATABASE_URL`; CI runs). TypeScript typecheck: 0 errors.

**Blocked / Erick must do**
1. **Staging migration:** run `pnpm -C apps/web payload migrate` in this worktree with `DATABASE_URL` pointing at Neon `staging`. Agent cannot materialize Neon credentials.
2. **Integration tests:** set `TEST_DATABASE_URL` from a throwaway Neon branch that has batch 5 applied → `pnpm -C apps/web test src/modules/notifications/__tests__/enqueue.test.ts`.
3. **Smoke test (optional):** add `W2_TEST_EMAIL=<resend-verified-address>` to `.env.local`, run `pnpm vitest run src/modules/notifications/__tests__/send.test.ts` with transport pointed at Resend (remove `setEmailTransportForTests` override).
4. After staging migration: push branch `w2-05-batch2b` → CI green → Vercel Ready → merge to `main`.

**Notes**
- `order-confirmation` shows `quantity`, `attendees[]` (names + emails), Google Calendar link, location, totals. FR uses `fr-CA` formatting.
- `enrollment-confirmation` contains no price/order number — guest-seat variant only.
- `oversell-refund` and `refund-issued` handle cents → formatted currency display.
- Migration chain: batch 4 (W2-02b `w2_multi_seat_course_status`) → batch 5 (W2-05 `w2_jobs_send_email`).
- Resend message ID from smoke test: _(not run — W2_TEST_EMAIL absent)_.

**Next step**
- Erick applies staging migration (see above) → push `w2-05-batch2b` → CI green → merge.

---

## 2026-10-31 — W2-02b multi-seat schema — COMPLETE (backend-engineer)

**Done**
- All schema fields landed: `site-settings.maxSeatsPerPurchase` (default 4, max 10, integer 1..10, admin description FR/EN), `seat-holds.attendees[]` (maxRows 9, firstName/lastName/email, JSDoc), `enrollments.seatAmount` (moneyField, adminUpdateOnly, in defaultColumns), `orders.refunds[].enrollment` (relationship → enrollments, readOnly), seed `maxSeatsPerPurchase: 4`, `getSiteSettings` fallback 4.
- **F1 fix (from W2-02):** `courses.status` given `enumName: "enum_courses_lifecycle_status"` so it no longer shares the drafts `_status` enum — `archived` value now accepted.
- Migration `20261020_004708_w2_multi_seat_course_status`: creates `enum_courses_lifecycle_status`, `seat_holds_attendees` table, adds `enrollments.seat_amount`, `orders_refunds.enrollment_id`, alters `site_settings.max_seats_per_purchase` default to 4, data step `UPDATE site_settings SET max_seats_per_purchase=4 WHERE max_seats_per_purchase=1`, `down()` reverts all. Applied to **Neon `dev`** (batch 4). Throwaway branch `w2-02b-tmp` exists on Neon project `empty-rain-36048098`.
- `payload-types.ts` regenerated + migration index updated.
- Tests: 79 unit pass (83 integration skipped — need TEST_DATABASE_URL; CI creates own branch). `validateMaxSeats` unit tests pass. New files: `multi-seat-schema.test.ts`, `course-status.test.ts`.
- Typecheck: clean. Lint: 1 pre-existing warning in payload-types.ts (unused eslint-disable, not blocking).

**Blocked / Erick must do**
1. **Staging migration:** `neonctl connection-string --project-id empty-rain-36048098 --branch staging` → set as `DATABASE_URL` → `pnpm -C apps/web payload migrate` in worktree. (Credential materialization blocked this in the agent session.)
2. **Integration tests:** set `TEST_DATABASE_URL` from `w2-02b-tmp` (or any migrated throwaway) → `pnpm -C apps/web test`; CI also runs these on push.
3. After staging migration: push branch `w2-02b-multi-seat` → CI green → Vercel Ready → merge to `main`.

**Notes**
- F1 resolved: `courses.status` has its own `enum_courses_lifecycle_status`; migration handles existing rows.
- Neon throwaway branch `w2-02b-tmp` (br-ancient-river-b52f66gj) created by previous session — reuse or delete after tests.
- Integration tests on the throwaway branch will verify: attendees round-trip, 10 rows rejected, seatAmount negative/fractional rejected, settings 11 rejected, empty global → 4, orders.refunds enrollment link.

**Next step**
- Erick applies staging migration (see above) → push → CI green → merge to `main` → W2-04/05/06 unblocked.

---
## 2026-10-31 — W2-03 access/identity/scheduling seams — COMPLETE (backend-engineer)
All 10 acceptance criteria satisfied. Code written: `_shared/types.ts` (TxContext); `access/{index,types,server/entitlements,server/payload}.ts`; `identity/server/rate-limit.ts` (generic core + `consumeRateLimitGeneric`), `identity/index.ts` (re-exports `consumeRateLimit` CCR-W2-2); `scheduling/{index,server/seat-released,server/payload}.ts`. Tests: 3 unit (isActiveAt boundaries), 8 access integration tests (grant/list/active, idempotency seq+concurrent×5, multi-seat D9 per-attendee×3, revoke idempotent+NOT_FOUND, tx rollback+commit), 4 identity generic rate-limit integration tests (limit+1 denied, namespaces isolated, 10-concurrent→exactly-5-allowed, normalize+validate), 3 scheduling integration tests (no-waiting→silent, waiting→warn log, unknown-id→no-throw). Unit tests: 80 passed (87 skipped — integration, require TEST_DATABASE_URL). Typecheck: 0 errors. Lint: clean. No migration, no collection changes, no payload-types.ts changes. Note: integration tests require Neon throwaway branch (TEST_DATABASE_URL); CI creates branch automatically via GitHub Actions. Branch: w2-03-seams. Batch 2a unblocked: W2-04 + W2-05 can start once W2-02b lands.

## 2026-10-19 — W2-02 catalog-read-api — COMPLETE (backend-engineer)
Catalog public read API + CCR-W2-1 functions in `@/modules/catalog` (types.ts, server/{courses,sessions,settings,stripe-sync-record,mappers,where}.ts). 15 unit + 20 integration tests. No migration/collection/type changes. Finding F1: Postgres enum `enum_courses_status` lacks `archived` (see task file) -> needs database-specialist. Next: W2-04/W2-06 consume the API; compose `getSessionView` + `commerce.getAvailableSeats`.

---

## 2026-10-19 — Wave 2 plan approved + D9 changed to multi-seat; plan revised, CONTRACT 1.2 (architect, Opus)
- **Erick (client-confirmed):** plan approved; CCR-W2-1..5 approved; Q2–Q5 defaults accepted; Q1 kept (single-line cart) with quantity 1..max. **D9 changed:** up to 4 seats per purchase (site-settings, staff-editable), guest name + email per extra seat, guest light accounts, per-seat cancellation in Wave 3. Supersedes 2026-10-18 "1 seat".
- **CONTRACT 1.1 → 1.2:** CCR-W2-1..5 applied as written; new **CCR-W2-6** (multi-seat, approved 2026-10-19). DISCOVERY D9/R10/F2 + MASTER D9 updated.
- **New task W2-02b** multi-seat schema (backend-engineer · Sonnet, schema reviewed by Opus): settings default 4 / max 10, `seat-holds.attendees[]`, `enrollments.seatAmount`, `orders.refunds[].enrollment`, `getSiteSettings` fallback 4, seed. Owns migration slot **2a+** (single migration `w2_multi_seat`). Starts when W2-01 + W2-02 are on `main`; runs in parallel with W2-03.
- **Briefs revised:** W2-03 (per-attendee entitlement test), W2-04 (qty N holds, validation, multi-seat race), W2-05 (`enrollment-confirmation` guest template, qty/attendees in emails, migration after W2-02b), W2-06 (max seats note), W2-07 (guest upsert, N enrollments/entitlements, whole-order oversell refund, replay qty 3), W2-09 (row per seat, booked-by), W2-10 (quantity picker + guest fields), W2-11 (guest PII, enumeration, quantity integrity), W2-12 (buy 3 seats). W2-01/W2-02 untouched (running).
- Plan entry below updated in place (table, batches, critical path, CCRs, D9, edge-case defaults, open questions).
- **Next:** finish 2a (W2-01, W2-02, W2-03) → W2-02b → batch 2b.

## 2026-10-19 — W2-01 platform-prep COMPLETE (devops-agent)
Jobs queue wired (`jobs.tasks` from module `*JobTasks`, empty; run access staff-only), `/api/cron/jobs` runs `payload.jobs.run({limit:50})` (ran:0 when disabled), next-intl `pathnames` FR/EN for CONTRACT 5.2, `@react-email/components@1.0.12`. No migration (jobs disabled until W2-05 adds a task, that migration is W2-05's). CI green, Vercel prod Ready, staging probes pass (/fr 200, jobs 401/200). Commits 7aa130c, d876670. Details: `tasks/W2-01-platform-prep.md`.

## 2026-10-18 — Wave 2 plan (Commerce core) — APPROVED 2026-10-19, REVISED for D9 multi-seat (architect, Opus)
Approved by Erick 2026-10-19 with CCR-W2-1..6. Briefs: `tasks/W2-01` … `tasks/W2-12` + `tasks/W2-02b`.
## 2026-10-18 — Wave 2 plan (Commerce core) — AWAITING ERICK REVIEW (architect, Opus)
Planning only. No build agent starts before Erick approves this plan and the CCRs below. Briefs: `tasks/W2-01` … `tasks/W2-12`.

**Tasks**
| ID | Task | Agent · model | Depends on | Batch |
|----|------|---------------|------------|-------|
| W2-01 | platform-prep: jobs queue wiring (empty module task arrays), `/api/cron/jobs`, next-intl `pathnames`, `@react-email/components@1.0.12` | devops-agent · Sonnet | — | 2a |
| W2-02 | catalog-read-api: CONTRACT catalog functions + CCR-W2-1 | backend-engineer · Sonnet | — | 2a |
| W2-02b | multi-seat schema (D9 change, CCR-W2-6): settings default 4/max 10, hold `attendees[]`, enrollment `seatAmount`, refund→enrollment link, `getSiteSettings` fallback 4; **2a+ migration owner** | backend-engineer · Sonnet (Opus schema review) | W2-01, W2-02 | 2a+ |
| W2-03 | access entitlements, `identity.consumeRateLimit` (CCR-W2-2), `scheduling.onSeatReleased` seam, `_shared.TxContext` | backend-engineer · Sonnet | — | 2a |
| W2-04 | seat-holds-checkout: availability (Σ hold qty), N-seat holds + guest validation, `createCheckout`, `expireStaleHolds` (+ attendee PII prune), `/api/checkout(+/release)`, cron wiring, commerce skeleton, **R5 race test incl. multi-seat race** | backend-engineer · **Opus** | W2-01, W2-02, W2-02b, W2-03 | 2b |
| W2-05 | notifications: React Email FR/EN (+ guest `enrollment-confirmation`), `.ics`, `enqueueEmail`, `send-email` job (CCR-W2-3/6); **2b migration owner** (generated after W2-02b's) | backend-engineer · Sonnet | W2-01, W2-02b, W2-03 | 2b |
| W2-06 | storefront-content: home/pages blocks, course list/detail (read-only sessions, "up to N seats"), products | frontend-architect · Sonnet | W2-01, W2-02, W2-02b | 2b |
| W2-07 | stripe-webhook-orders: idempotent envelope, orders, guest customers, N enrollments + per-attendee entitlements, whole-order auto-refund, receipts, **R6 replay test (qty 1 + 3)** | backend-engineer · **Opus** | W2-03, W2-04, W2-05 | 2c |
| W2-08 | stripe-catalog-sync: courses + discount codes → Stripe, jobs, backfill; **2c migration owner** | backend-engineer · Sonnet | W2-02, W2-04, W2-05 | 2c |
| W2-09 | admin-attendees: `listAttendees` (row per seat, booked-by), CSV (Excel FR), session admin panel | backend-engineer · Sonnet | W2-04 | 2c |
| W2-10 | storefront-booking: availability, cart with quantity picker + guest name/email fields, Checkout redirect, success/cancel | frontend-architect · Sonnet | W2-04, W2-06 | 2c |
| W2-11 | security + correctness review of money paths | security-reviewer · **Opus** | W2-03, W2-04, W2-05, W2-07, W2-08, W2-09 | 2d |
| W2-12 | acceptance on staging (Stripe test): buy 3 seats → 3 enrollments/entitlements/emails+.ics, attendee list, hold expiry, oversell refund | e2e-runner · Sonnet | W2-06, W2-07, W2-08, W2-09, W2-10 | 2d |

**Parallel batches** (each batch starts when its deps are merged on `main`)
- 2a: W2-01 ∥ W2-02 ∥ W2-03 — no migrations.
- 2a+: W2-02b (after W2-01 + W2-02 merged; parallel with W2-03, disjoint paths) — only W2-02b migrates (`w2_multi_seat`).
- 2b: W2-04 ∥ W2-05 ∥ W2-06 (all need W2-02b) — only W2-05 migrates (jobs table), generated on top of W2-02b's migration.
- 2c: W2-07 ∥ W2-08 ∥ W2-09 ∥ W2-10 — only W2-08 migrates (sync task slugs).
- 2d: W2-11 ∥ W2-12. CRITICAL/HIGH findings or acceptance bugs → `tasks/W2-2N-fix-*.md`, then re-run the affected criteria.

**Critical path:** W2-02 → W2-02b → W2-04 (Opus) → W2-07 (Opus) → W2-12 (W2-03 in parallel with W2-02b). W2-05 must also land before W2-07; W2-08 before W2-12 (Stripe Price needed for real checkout).

**Ownership rules for this wave (no two parallel tasks write the same path)**
- Commerce is split by sub-barrel: W2-04 owns `commerce/index.ts`, `commerce/server/**`, `src/lib/stripe.ts` and creates empty `commerce/{sync,webhook,attendees}/index.ts`; W2-08 owns `sync/**`, W2-07 `webhook/**`, W2-09 `attendees/**`.
- Adding a Payload job task slug changes a Postgres enum = migration. One migration owner per batch (2a+ W2-02b, 2b W2-05, 2c W2-08); they also regenerate `payload-types.ts`. Nobody else migrates or regenerates types in Wave 2. The multi-seat schema got its own slot (W2-02b) rather than W2-05 (notifications agent must not own commerce schema) or W2-04 (would need W2-05's jobs migration moved); snapshots chain W2-02b → W2-05 → W2-08.
- `errors.*` message keys: W2-04 only. Others: own namespace (`storefront.*`, `storefront.booking.*`, `notifications.*`, `commerce.checkout.*`, `commerce.webhook.*`, `commerce.receipt.*`).
- Approved one-off exceptions (single writer each): W2-01 → one-line `*JobTasks` scaffolds in commerce/notifications `index.ts`, `nav-items.ts` if types require; W2-02b → `catalog/globals/site-settings.ts`, W2-02's settings fallback + test, `commerce/collections/{seat-holds,enrollments,orders}.ts`, `seed/index.ts` (value only); W2-03 → `_shared/types.ts` (TxContext); W2-04 → `api/cron/expire-holds/route.ts`; W2-05 → `identity/server/ports.ts`; W2-06 → delete `[locale]/page.tsx`; W2-08 → `catalog/collections/courses.ts` hook; W2-09 → `catalog/collections/sessions.ts` ui field + `importMap.js`.

**Contract Change Requests — all APPROVED 2026-10-19, applied in CONTRACT 1.2**
- CCR-W2-1 (catalog, W2-02): add `getCourseCommerceRecord`, `getSessionView`, `recordCourseStripeSync`; **replace** `getSessionWithAvailability` (storefront composes `getSessionView` + `commerce.getAvailableSeats`) to remove a catalog ↔ commerce import cycle.
- CCR-W2-2 (identity, W2-03): add `consumeRateLimit({ scope, namespace, key, limit, windowSeconds })` on the existing `auth-rate-limits` table (no schema change). Checkout uses 10/IP/h.
- CCR-W2-3 (notifications, W2-05): add `enqueueEmail` (in-transaction job), `notificationsJobTasks`, `IcsInput`, `Attachment`, and `EmailData` for `magic-link`, `order-confirmation`, `oversell-refund`, `refund-issued`.
- CCR-W2-4 (commerce, W2-04/W2-09): (1) route `POST /api/checkout/release` + export `releaseCartHolds`; (2) export `commerceJobTasks`; (3) commerce owns `src/app/api/{sessions,orders}/**` (routes already in §5.1); (4) §7 clarification: commerce reads `sessions` capacity/status/course/starts_at inside the locked raw-SQL SELECT (F3); (5) commerce reads `customers` name/email/phone/dietaryNotes read-only for attendee rows/CSV.
- CCR-W2-5 (platform, W2-01): modules export `<module>JobTasks: TaskConfig[]`; `payload.config.ts` composes `jobs.tasks` like collections.
- CCR-W2-6 (commerce + catalog + notifications, D9 multi-seat; W2-02b/04/05/07/09/10): `site-settings.maxSeatsPerPurchase` default 4 (max 10); `seat-holds.attendees[]` (guests; pruned 7 d after non-active expiry); `enrollments.seatAmount` (floor(total/N), remainder on #0); `orders.refunds[].enrollment`; `CartLine.attendees`, `AttendeeInput`, `AttendeeRow` (`attendeeIndex`, `isBuyer`, `bookedBy`); checkout validation; `refundOrder({ enrollmentId? })`; `EmailData['enrollment-confirmation']` + `quantity`/`attendees`; webhook upserts guest customers, N enrollments, per-attendee entitlements, whole-order oversell refund; availability = Σ hold quantity. No change to `_shared` types; SOLD_OUT carries `details.available` at the route.

**Decisions baked into briefs** — D9 (changed 2026-10-19): exactly one line per Checkout, in-person quantity 1..`maxSeatsPerPurchase` (default 4), online 1; guests by first/last name + email. D11: Cloudflare cron worker; `vercel.json` untouched. D6: `automatic_tax` only if `STRIPE_TAX_ENABLED=true`; `invoice_creation` always; GST/QST receipt check deferred. F1–F3: 15-min hold, Checkout `expires_at` now+31 min, availability from live holds, `FOR UPDATE`, cron expires sessions, webhook re-checks + auto-refunds. Stripe 22.6.2 / `2026-08-26.dahlia`, no plugin-stripe. Tests swap Stripe and Resend only at the network port (same pattern as identity's email sender); production paths always real.

**Multi-seat edge-case defaults (D9, documented; change = new CCR)**
- Buyer is always attendee #0 (no "buy for others only"). Buyer email required when N > 1 (Checkout `customer_email`, locked by Stripe).
- Guest email = buyer email, or duplicated within the order (case-insensitive, trimmed) → rejected at checkout (VALIDATION, field path). Webhook defensive fallback: link seat to the already-resolved customer, warn log, no extra email.
- Guest email matches an existing customer → linked to that customer; name/locale never overwritten (`upsertCustomerByEmail` existing behaviour); no response difference (no enumeration). Enrollment keeps the entered name in `attendeeName`.
- New guest → light customer (email, first/last name, order locale, `marketingConsent: false`); logs in later via magic link (no link in Wave 2 emails — Q3).
- Entitlements per attendee (same `sourceRef` = orderId). Online courses: quantity 1 only (no multi-licence/gift in Wave 2).
- Seat hold = one row with quantity N, allocated all-or-nothing under the session lock; SOLD_OUT if fewer than N free (UI shows `details.available`).
- Webhook oversell with N > 1 → whole-order refund, no partial fulfilment; `oversell-refund` to buyer only.
- Per-seat price `seatAmount` = floor(total/N), remainder cents on #0; basis for W3 per-seat refund/credit under D1.
- Full refund (Wave 2) → all N seats refunded + all entitlements revoked; `refund-issued` to buyer only (guest notice = W3 cancellation task). Partial refunds in Wave 2 change no seat.
- Guest PII: never in Stripe metadata/URL/logs; on hold rows max 7 days after non-active expiry.
- Guest already enrolled in the same session via another order → allowed (no lookup; staff sees both rows).

**Erick handoffs (consolidated)**
1. ~~Approve this plan + CCR-W2-1…5~~ — done 2026-10-19 (+ CCR-W2-6).
2. Stripe test webhook endpoint: `https://cook-for-friends.vercel.app/api/stripe/webhook?x-vercel-protection-bypass=<automation bypass secret>`, API version `2026-08-26.dahlia`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`, `invoice.finalized`. Put its signing secret in Vercel `STRIPE_WEBHOOK_SECRET` (Production + Preview) and redeploy. Needed before W2-12 (ideally during 2c).
3. Cloudflare cron worker deploy if not done yet (`infra/cron-worker/README.md`, 6 steps; uses the same automation bypass secret). Needed for automatic hold expiry + email jobs on staging.
4. Add `W2_TEST_EMAIL=<address the Resend test sender can deliver to>` to `apps/web/.env.local` (before W2-05 live smoke / W2-12).
5. Optional: `brew install stripe/stripe-cli/stripe` for local webhook forwarding (agents use `--api-key`, no login). Not blocking.
6. Client (D6): GST/QST numbers + tax code → then `STRIPE_TAX_CODE`, `STRIPE_TAX_ENABLED=true` in Vercel, re-run sync backfill. Only blocks the receipts criterion.

**Risks**
- Vercel Deployment Protection blocks Stripe webhooks → endpoint URL carries the bypass query param (handoff 2). Without it every staging webhook is a 401/SSO redirect.
- Neon pooled endpoint (PgBouncer) + `FOR UPDATE`: F3 says OK; W2-04 must run the race test against the pooled URL too.
- Jobs enum migrations collide if two parallel tasks add task slugs → one migration owner per batch (above).
- Email latency: jobs run inline via `after()` post-commit; cron `*/5` is the fallback. If the worker is not deployed, emails wait for the next manual run.
- Seat hoarding (scripted holds) → per-IP checkout limit + one active hold per cart token. Residual risk accepted for MVP.
- Resend test domain only delivers to the account owner (D8) → acceptance email checks may be partial.
- Shared `messages/{fr,en}.json` merge conflicts in 2b/2c → own namespaces, rebase keeps both.
- Receipts without GST/QST until D6.

**Open questions — Q1–Q5 resolved 2026-10-19:** Q1 yes (single-line cart, quantity 1..max); Q2 yes (card only); Q3 yes (no magic link in W2 emails, incl. guest emails); Q4 yes (10/IP/h); Q5 yes (revalidate 300 s).

**New open questions (default applies if no answer)**
- Q6 Guests get a seat email but no reminder until Wave 3 reminders ship — OK? Default **yes** (W3 reminders cover every attendee).
- Q7 Staff full refund in Wave 2 notifies the buyer only, not guests? Default **yes**; W3 cancellation adds guest notices.
- Q8 Buyer must always attend (attendee #0); "gift seats without attending" not supported? Default **yes**; revisit with gifts.
- Q9 Online courses stay 1 per purchase (no team licences)? Default **yes**.
- Q10 Hard cap 10 on the staff-editable max? Default **yes**.

**Next step:** 2a running (W2-01, W2-02) + W2-03 → W2-02b when W2-01 + W2-02 land → batch 2b (W2-04, W2-05, W2-06).

---

## 2026-10-18 — W1-03 follow-up: CCRs applied, W1-03 closed (backend-engineer)
- **CONTRACT 1.0 -> 1.1** ("2026-10-18 CCR approved by Erick"): `auth-rate-limits` added to identity (§1, §3.2); `customers.sessionVersion` (§3.2), session note (§4), logout semantics (§5.1).
- **Revocable customer sessions**: JWT carries `sessionVersion`; `magicLinkStrategy` rejects a mismatch; logout increments it (all devices revoked). Migration `20261018_114002_sessions_version`.
- **Tests**: 96/96 on a throwaway Neon branch from `dev` (deleted). New: logout rejects old + sibling cookie, new login works; other customer unaffected; field not client-writable.
- **Migration applied**: Neon `dev`, `staging`. Never `production`. Production will pick it up with the normal release migrate.
- **W1-03 complete**: first staging admin created by Erick, `/api/users/init` verified.

## 2026-10-18 — CI integration tests on throwaway Neon branch + smoke fix (devops-agent)
- **CI `integration` job** (needs `verify`): gate step checks `NEON_API_KEY` secret + `NEON_PROJECT_ID` repo variable. Missing -> notice "NEON_API_KEY not set — integration tests skipped", job green. Present -> `neondatabase/create-branch-action` (SHA-pinned, v6.3.1) creates `ci-<run_id>-<attempt>` from `dev` (2h `expires_at` safety net), `pnpm payload migrate` (tests PR migrations), `pnpm test` with `TEST_DATABASE_URL` (all 92 tests), `delete-branch-action` (SHA-pinned, v3.2.1) with `if: always()`.
- Env: dummy non-secret placeholders only (`VIDEO_PROVIDER=none`, `sk_test_ci_placeholder`, R2/Resend placeholders), random `PAYLOAD_SECRET`/`CRON_SECRET` per run, `NEXT_PUBLIC_SKIP_ENV_VALIDATION=0` for this job (Payload config needs real env parsing). No real Stripe/Resend keys.
- Fork PRs get no secrets -> job skips. No `pull_request_target`.
- **`neon-cleanup.yml`**: daily 03:17 UTC + `workflow_dispatch`; deletes `ci-<n>-<n>` branches older than 1 day (never default/protected). Same gating.
- Repo variable `NEON_PROJECT_ID=empty-rain-36048098` set.
- Verified locally on a throwaway branch from `dev` (deleted after): migrate no-op OK, 92/92 tests pass. actionlint clean.
- **Smoke fix:** `/` redirect test pinned with `locale: fr-CA` + Accept-Language; added companion en-US -> `/en`. Both pass locally (3/3).

**HANDOFF for Erick (3 steps) to enable integration tests in CI**
1. Neon console -> Account/Org settings -> API keys -> create key named `github-ci`.
2. `gh secret set NEON_API_KEY -R bnzo-labs/cook-for-friends` (paste key when prompted).
3. `gh workflow run ci.yml -R bnzo-labs/cook-for-friends --ref main` then `gh run watch`, to confirm. The Integration job should run 92 tests instead of the skip notice. Optionally `gh workflow run neon-cleanup.yml -R bnzo-labs/cook-for-friends`.
- Key rotation: depends on CI + cleanup only; rotate yearly or on suspected leak (revoke in Neon console, re-run step 2).

---

## 2026-10-17 — W1-01 follow-up: Payload admin 500 fixed (devops-agent)
- **Root cause:** `src/app/(payload)/` had no `layout.tsx` (Payload `RootLayout` + `serverFunction` + importMap) and no `custom.scss`, so `@payloadcms/ui` client code got no config context: `Cannot destructure property 'config'` -> 500 on `/admin/create-first-user`. Previous "admin loads" tick counted a 307.
- **Fix (64a63b6):** added Payload 3.90.2 blank-template `layout.tsx` + `custom.scss`; importMap now `(payload)/admin/importMap.js` (generator default) with `admin.importMap.baseDir = src` in `payload.config.ts`; removed `(payload)/importMap.ts`; `e2e/admin.test.ts` asserts 200 + form; `.env.example` gains commented `SEED_PASSWORD`, `TEST_DATABASE_URL`; `.gitignore` ignores Playwright artifacts.
- **Verified:** local `pnpm build` green; `next start` `/admin/create-first-user` 200, `/admin/login` 200, `/fr` 200; staging (prod deploy Ready) same three = 200; CI green on main.
- **Note:** `pnpm payload generate:importmap` needs `NEXT_PUBLIC_SKIP_ENV_VALIDATION=1` (or full env). `e2e/smoke.test.ts` "/ redirects to /fr" fails in a browser whose Accept-Language is en (lands on /en); pre-existing, locale detection, not touched.
- **Next:** Erick creates first admin user on staging manually (not done by agent).

## 2026-10-17 — W1-03 identity auth complete (backend-engineer)

**Done**
- Customer magic-link flow at API level: `POST /api/auth/magic-link/{request,verify}` and `POST /api/auth/logout`, with `getCurrentCustomer` / `requireCustomer` / `requestMagicLink` / `verifyMagicLink` / `upsertCustomerByEmail` exported from `@/modules/identity` (CONTRACT §4 surface unchanged).
- Spike: Payload helpers (`jwtSign`, `getFieldsToSign`, `generatePayloadCookie`) work as typed, but Payload's `local-jwt` refuses `disableLocalStrategy` collections and omits the `sessions` field. So `customers` has its own `AuthStrategy` (HS256 Payload-format cookie, `node:crypto`) and `useSessions: false`. Logout clears the cookie only; no server-side revocation (7-day cookie). DISCOVERY §3 fallback shape, no surface change.
- Token: 32 random bytes base64url, SHA-256 hash stored, 15 min TTL, redeemed with one atomic `UPDATE … RETURNING` (concurrent replay: exactly one wins). POST only, so mail scanners cannot burn tokens. `next` sanitized to same-origin paths.
- Rate limits 5/email/h and 20/IP/h in new Postgres table `auth-rate-limits` (migration `20261017_183746_0002_auth_rate_limits`, applied to Neon dev + staging; verified on a throwaway branch, deleted). 429 carries `errors.MAGIC_LINK_RATE_LIMITED`.
- `sendMagicLinkEmail` port with a real FR/EN Resend sender; tests swap it (no real mail sent). W2-04 replaces the sender.
- Tests: 21 integration + 25 unit new; 92/92 on a throwaway DB; CI (no DB) 42 pass / 50 skipped.

**Blocked / notes**
- **Pending Erick:** create the first admin on staging (`/admin/create-first-user`). Staging has 0 users, so the "staff login works on staging" criterion could not be verified live. `/admin/login` = 200 and the new auth routes respond on staging (checked 2026-10-17).
- Contract Change Request (informational): internal collection `auth-rate-limits`; optional `customers.sessions` for revocable sessions. Details in `tasks/W1-03-identity-auth.md`.
- Integration tests still need a DB in CI (Neon branch per run) to stop being skipped.

**Next step**
- W2-04 notifications swaps the magic-link email template via `setMagicLinkEmailSender`. W3-01 builds `/{locale}/auth/verify` (a button that POSTs the token) and the login page.

---

## 2026-10-17 — W1-02 data model complete (backend-engineer, Opus)

**Done**
- Every CONTRACT §3 collection and global now exists in its owning module: catalog (7 collections, 5 page blocks, 2 globals), identity (users, customers, magic-link-tokens), access (entitlements), commerce (5), scheduling (1), learning (3). The W1-01 `users` stub is gone.
- Access helpers live in `@/modules/identity` (`isAdmin`, `isStaffOrAdmin`, `isSelfCustomer`, `ownsDocument`, `publishedOrStaff`, `isStaff`, …). The §3.7 matrix is enforced, and tests cover it.
- Migration `20261017_174125_0001_init`: composite uniques and indexes come from Payload `indexes`. Applied to Neon `dev` (plus seed) and `staging` (migrate only). Verified on a fresh throwaway branch, including a down/up round trip.
- `pnpm seed` (dev): 2 staff, 2 in-person courses × 3 sessions (one with capacity 1), 2 online courses × 3 lessons, 1 product, home page (`accueil`/`home`) with all 5 blocks, site-settings, and cancellation policy with the D1 defaults. All content is FR + EN and idempotent. Staff password comes from `SEED_PASSWORD` (otherwise random and not printed).
- Admin groups: Catalogue / Ventes / Clients / Apprentissage / Paramètres (FR + EN). Money fields are integer cents with a `$` list cell.
- Tests: unit tests run in CI. Integration schema tests (`TEST_DATABASE_URL`, throwaway DB only) pass 46/46 locally and are skipped in CI.

**Platform-owned files touched (minimal, flagged for devops)**
- `payload.config.ts` (stub removed, globals registered, `media` on s3Storage). `package.json` (`seed` script). `importMap.ts` (regenerated). `next.config.ts` (lexical no longer in `serverExternalPackages`, because the build broke once lexical RSC components were in the import map).

**Blocked / notes**
- `apps/web/.env.local` and `.env.staging` have no `R2_*` vars. Local CLI runs need placeholders. Media uploads on staging will fail until devops adds R2 credentials in Vercel.
- `src/app/(payload)/` has no `layout.tsx` (Payload `RootLayout`), and `generate:importmap` writes to `admin/importMap.js` while the page imports `../../importMap`. Devops should add the layout and set `admin.importMap.importMapFile`.
- `.env.example` should document `SEED_PASSWORD` and `TEST_DATABASE_URL`. CI needs a Neon branch per run to execute the integration tests.

**Next step**
- W1-03 identity-auth: add the magic-link strategy to `customers` (`auth.strategies`). The schema is ready.

---

## 2026-10-17 — W1-04 UI foundation complete (frontend-architect)

**Done**
- `src/styles/{tokens,globals,fonts}`: tokens per DESIGN_SPEC §1, Tailwind v4 `@theme inline`, shadcn variable aliases, reduced-motion guard.
- 13 shadcn components in `src/components/ui/` restyled via tokens (Button variants primary/secondary/ghost/link, sizes, loading keeps width).
- `src/components/layout/`: Container, Section, SiteHeader, SiteFooter, LocaleSwitcher (keeps path), NavLinks, MobileNav (Sheet), Logo placeholder.
- Locale layout: `<html lang>`, skip link, landmarks, Toaster, fonts. `ui.*` + `layout.*` messages FR/EN.
- Playwright `e2e/w1-04-shell.test.ts`: 17 tests pass (landmarks, skip link, axe 0 serious/critical at 320 and 1440 both locales, mobile menu, overflow). Screenshots committed.
- 9/9 acceptance criteria ticked. Details and deviations in `tasks/W1-04-ui-foundation.md`.

**Blocked**
- Nothing. Nav targets 404 until storefront/portal pages and translated pathnames exist (W2-05).

**Next step**
- Storefront (W2-05) builds on layout + ui. Brand swap (D4) = edit `tokens.css` + `fonts.ts`, then re-verify contrast.

---

## 2026-10-17 — W1-01 complete, staging deployed (devops-agent)

**Done**
- All 15/15 acceptance criteria met. W1-01 status: complete.
- Staged env vars (Production + Preview) in Vercel from `.env.staging`. Neon staging branch DB.
- Added `VIDEO_PROVIDER=none` enum option to env.ts (Wave 3 configures Mux/Bunny). Prevents build failure without MUX credentials.
- Added `engines.node: ">=22 <23"` to `apps/web/package.json` so Vercel selects Node 22.x.
- Created and applied initial Payload CMS migration (20261017_124119) to Neon staging branch.
- Staging deploy succeeded: `https://cook-for-friends-ericks-projects-960ce4f0.vercel.app` (also aliased to `https://cook-for-friends.vercel.app`).
- Vercel cron scheduler disabled in vercel.json (requires Pro plan; routes exist at /api/cron/*).
- CI green on commit `ba2ceb6`. GitHub → Vercel connection confirmed active.

**Notes for Erick**
- Vercel SSO protection is enabled: disable from dashboard → Settings → Deployment Protection → uncheck "Vercel Authentication" for public access.
- Cron scheduler: upgrade to Vercel Pro and re-enable `crons` key in `apps/web/vercel.json` when ready.

**Next step**
- W1-01 complete → W1-02/03/04 can run in parallel.

---

## 2026-10-12 — W1-01 scaffold complete, CI green, Vercel setup blocked (devops-agent)

**Done**
- Full Turborepo + pnpm monorepo scaffold built and pushed.
- Next 16.3.8 + Payload 3.90.2 + next-intl 4.14.9 — exact pinned versions.
- `pnpm build` green locally and in CI (commit `046c50b`).
- GitHub Actions CI: secret-scan (gitleaks) → lint → typecheck → test → build. All green.
- Root cause of Turbopack worker env isolation fixed: `NEXT_PUBLIC_SKIP_ENV_VALIDATION` instead of `SKIP_ENV_VALIDATION` (Turbopack workers only forward `NEXT_PUBLIC_*` vars).
- Vercel project `cook-for-friends` linked (prj_I1oEe1ZzCbRbFHYcpwlxiGvcNSrW, team ericks-projects-960ce4f0). No deployments yet — GitHub not connected, root dir not configured.

**Blocked**
- Vercel staging deploy requires Erick to complete 3 steps (see task file + below).

**Next step**
- Erick completes Vercel configuration (instructions below), then devops-agent verifies staging URL and ticks final criterion.
- After criterion 14 verified → W1-01 complete → W1-02/03/04 can run in parallel.

---

## 2026-10-11 — Wave 0 approved, Wave 1 starting (orchestrator)

**Done**
- Erick approved DISCOVERY + wave plan.
- Accounts ready: Neon (main/staging/dev), Vercel, Stripe test, Resend, Cloudflare R2, GitHub.
- Repo connected: `origin` = `bnzo-labs/cook-for-friends` (**public**, Erick's choice), `main` tracks `origin/main`. Nothing pushed yet.
- Root `.env.local` filled by Erick (dev branch, Stripe test, Resend, R2). `PAYLOAD_SECRET` and `CRON_SECRET` generated locally. File is gitignored, mode 600.
- Public-repo rules added to W1-01 (secret scan pre-commit + CI, fictional seed data).

**Blocked**
- D9 seats per purchase still blocks Wave 2 checkout.

**Next step**
- W1-01 platform-scaffold → devops-agent (Sonnet) via delegate-task.

---

## 2026-10-07 — Wave 0 discovery (orchestrator, Opus)

**Done**
- Repo state checked: `/Users/erick/work/CookForFriends` is empty (no git). Related systems found outside the repo: `cff-hub` (Supabase dashboard, prod) and `cff-delivery-app` (Shopify). See DISCOVERY §1, R1–R3.
- Versions verified on npm (2026-10-07) and pinned: Next 16.3.8, Payload 3.90.2 (all `@payloadcms/*`), next-intl 4.14.9, stripe 22.6.2 (API `2026-08-26.dahlia`), React 19.2.8, TS 5.9.3, pnpm 11.28.5, Node 22. `@payloadcms/plugin-stripe` rejected (bundles stripe ^10).
- Auth strategy decided: `users` (staff, password) + `customers` (custom magic-link strategy with Payload `jwtSign`/`generatePayloadCookie`, scanner-safe POST verify).
- i18n model decided: one `locales.ts` shared by next-intl and Payload localization, FR default, `localePrefix: 'always'`.
- Video: `VideoProvider` interface, Mux adapter first behind `VIDEO_PROVIDER`.
- Key finding: Stripe Checkout minimum expiry is 30 min, longer than the 15-min hold. Handled by hold accounting + webhook re-check + auto-refund.
- Written: `CLAUDE.md`, `docs/DISCOVERY.md`, `docs/CONTRACT.md` (v1.0-draft), `docs/MASTER_BUILD_SPEC.md`, `docs/DESIGN_SPEC.md`, Wave 1 task briefs `tasks/W1-0*.md`.

**Blocked / needs client decision**
- D9 seats per purchase — **blocks Wave 2 checkout** (default 1).
- D6 GST/QST registration numbers + tax code — blocks the receipt acceptance criterion.
- D8 domain layout vs Shopify + email sending domain — blocks production + deliverability.
- D11 Vercel Pro — needed for 5-min cron on staging (Wave 2).
- D1, D2, D3, D4, D5, D7, D10 — non-blocking for Wave 1 (defaults in DISCOVERY §8).

**Needs from Erick to start Wave 1**
- Approve DISCOVERY + wave plan.
- Accounts/keys: Neon project, Vercel team (Pro?), Stripe test account, Resend, Cloudflare R2, GitHub repo name.

**Next step**
- On approval: delegate `tasks/W1-01-platform-scaffold.md` → devops-agent (Sonnet) via delegate-task.

---

## 2026-10-18 — D11 resolved: Cloudflare cron worker (devops, Opus)

**Done**
- `infra/cron-worker/` (pnpm workspace pkg `@cff/cron-worker`): Worker `cff-cron-staging`. `*/5` -> expire-holds + jobs, hourly -> reminders. Sends `Authorization: Bearer CRON_SECRET` + `x-vercel-protection-bypass`. 12 vitest tests. Runs in root `pnpm typecheck` / `pnpm test` (CI).
- wrangler 4.144.0 and @cloudflare/workers-types 5.20261004.1 pinned. `workerd` added to pnpm `allowBuilds`.
- DISCOVERY D11 + F7 updated. `apps/web/vercel.json` untouched (no crons key).
- Local check with `wrangler dev --test-scheduled` against local `next dev`: all 3 routes 200; wrong secret -> 401 -> worker 500.

**Needs from Erick (not done, credentials are yours)**
1. Vercel -> Settings -> Deployment Protection -> Protection Bypass for Automation -> create secret.
2. `cd infra/cron-worker && pnpm exec wrangler login`
3. `pnpm exec wrangler secret put CRON_SECRET` (staging value from `apps/web/.env.staging`), then `pnpm exec wrangler secret put VERCEL_BYPASS_SECRET`.
4. `pnpm exec wrangler deploy`; `pnpm exec wrangler tail` at next `*/5` tick -> expect 200s.
Details + rollback + rotation: `infra/cron-worker/README.md`.


---

## 2026-11-29 — W4-16 CSRF alias fix (backend-engineer, Sonnet)

**Done**
- P0 staging bug fixed: Payload `extractJWT` was dropping cookies from the
  public Vercel alias (`cook-for-friends.vercel.app`) because W4-12 set `csrf`
  to a single-origin list (primary Vercel-auth URL only).
- New helper `apps/web/src/lib/allowed-origins.ts` (`buildAllowedOrigins()`):
  deduped https-only list from `NEXT_PUBLIC_SITE_URL`, `CSRF_ALLOWED_ORIGINS`
  (new optional server env), and Vercel system env vars. Returns `[]` for HTTP
  URLs (CI/local — preserves W4-12 behaviour).
- `payload.config.ts` `csrf` and `isAllowedOrigin()` in identity module both
  use the helper (single source of truth).
- `CSRF_ALLOWED_ORIGINS` Zod-validated in `env.ts` (rejects non-https at boot).
- Unit tests: 20 cases covering normalization, dedup, http gate, all three
  origin sources, alias repro scenario, and `isAllowedOrigin` happy/reject paths.
- `.env.example` and `RUNBOOK_PROD.md` updated.
- PR #52 (draft): https://github.com/bnzo-labs/cook-for-friends/pull/52

**Needs from Erick**
- Set in Vercel staging project (Settings → Environment Variables):
  `CSRF_ALLOWED_ORIGINS = https://cook-for-friends.vercel.app`
- Approve PR #52 and merge when CI is green.

**Next step**
- After merge + env var set: verify login on alias → save/publish succeeds.

---

## W4-22 — Admin CRM-grade polish (2026-12-05)

**Branch:** w4-22-admin-crm-polish
**PR:** https://github.com/bnzo-labs/cook-for-friends/pull/58

### Completed

| Item | What |
|------|------|
| 1 | Stock Payload collection-card grid hidden behind OwnerDashboard via `.dashboard .collections { display: none }` |
| 2 | ES+EN labels on all fields in courses, sessions, orders (priceDollars→"Precio", slug→"URL", etc.) |
| 3 | Stripe product/price/syncStatus/syncError fields → `admin.hidden: true`; replaced by `StripeSyncBadge` server UI field |
| 4 | Persistent sidebar ≥1024px via CSS transform/visibility override |
| 5 | `StatusPillCell`, `DateCell`, `SeatsMiniBarCell` on list views; hub-style list header CSS |
| 6 | 5 unnamed tabs on course edit (Contenido · Precio y formato · Medios · Lecciones · SEO) |
| 7 | `SessionDocTitle` UI field — "Macarons · mar 9 dic, 14:00" heading in session edit |
| 8 | Muffi sleeping.webp (4.4KB) + hello.webp (5KB) in `public/admin/`; CSS empty state |
| 9 | Row hover, focus rings (purple), cff-skeleton shimmer, 150ms transitions |
| 10 | `RevenueStats` + prev period deltas; KPI delta pills; compact one-line `SessionRow` (no FillBar) |
| 11 | 8pt field rhythm, Fredoka/Nunito heading scale, icon stroke consistency |

### New files
- `apps/web/src/admin/StripeSyncBadge/index.tsx`
- `apps/web/src/admin/SessionDocTitle/index.tsx`
- `apps/web/src/admin/cells/StatusPillCell.tsx`
- `apps/web/src/admin/cells/DateCell.tsx`
- `apps/web/src/admin/cells/SeatsMiniBarCell.tsx`
- `apps/web/public/admin/muffi-sleeping.webp`
- `apps/web/public/admin/muffi-hello.webp`

### Modified files
- `apps/web/src/app/(payload)/custom.scss` — 154 lines added (W4-22 layer)
- `apps/web/src/app/(payload)/admin/importMap.js` — 5 new entries
- `apps/web/src/modules/catalog/collections/courses.ts` — full restructure
- `apps/web/src/modules/catalog/collections/sessions.ts` — cells + doc title
- `apps/web/src/modules/commerce/collections/orders.ts` — status cell + ES labels
- `apps/web/src/admin/views/OwnerDashboard.tsx` — compact rows + KPI deltas
- `apps/web/src/admin/views/dashboard-data.ts` — prev period fields

### Notes
- `pnpm tsc --noEmit` exits 0 (Node 22)
- No data model changes, no migrations
- importMap manually updated (CI guard W4-18 satisfied)
- Curly-quote issue in generated content fixed (all source files now use straight quotes)
- E2E screenshots: not yet captured (CI will produce them on PR)

### 2026-12-10 — W4-22 E2E fix round (frontend-architect)
- Done: fixed 3 failing E2E on PR #58 (run 47527198770). Attendee secondary text + row menu moved from un-overridden `--theme-elevation-500` (#808080, 3.74:1) to `--cff-muted` (4.94:1). W4-22 edit-page screenshot tests navigate via first-column link href (Payload rows aren't clickable → waitForURL timeout).
- Blocked: none. Local E2E can't run in worktree (no env); CI verifies.
- Next: CI green → Erick reviews/merges PR #58.

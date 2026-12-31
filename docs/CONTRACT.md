---
version: 1.3
status: draft — frozen on Wave 0 approval (1.3 = Wave 3 CCRs, pending Erick approval)
owner: orchestrator
---

# CONTRACT — Cook for Friends Platform

Every agent reads this before working. **You may not change another module's surface (exports, collection fields, routes, events) without an orchestrator decision.** To propose a change, write it in your task file under `## Contract Change Request` and stop.

Pins and the reasons for them are in `docs/DISCOVERY.md` §2. Requirements are in `docs/MASTER_BUILD_SPEC.md`.

---

## 1. Module map and ownership

All app code lives in `apps/web/src/`. A module = one folder in `apps/web/src/modules/<name>/` with:
- `collections/*.ts` — Payload collections the module **owns** (only the owner writes these files)
- `index.ts` — the **public surface**. Other modules import **only** from `@/modules/<name>`. Deep imports are blocked by ESLint `no-restricted-imports`.
- `server/*` — internal implementation
- `__tests__/*` — Vitest

| Module | Owns collections / globals | Owns paths (exclusive write) | Agent / model |
|--------|----------------------------|------------------------------|---------------|
| `platform` | — | `/` root configs, `turbo.json`, `pnpm-workspace.yaml`, `packages/*`, `apps/web/{package.json,next.config.ts,tsconfig.json,vercel.json,.env.example}`, `apps/web/src/payload.config.ts`, `apps/web/src/proxy.ts`, `apps/web/src/i18n/*` (except `messages/`), `apps/web/src/lib/{env,db,payload,r2}.ts`, `apps/web/src/app/(payload)/**`, `apps/web/src/app/api/cron/**`, `.github/**` | devops-agent / Sonnet |
| `catalog` | `products`, `courses`, `sessions`, `lessons`, `materials`, `pages`, `media`, globals `site-settings`, `cancellation-policy`, page blocks | `src/modules/catalog/**` | backend-engineer / Sonnet (schema reviewed by Opus) |
| `identity` | `users` (staff), `customers`, `magic-link-tokens`, `auth-rate-limits` | `src/modules/identity/**`, `src/app/api/auth/**` | backend-engineer / Sonnet |
| `access` | `entitlements` | `src/modules/access/**` | backend-engineer / Sonnet |
| `commerce` | `orders`, `seat-holds`, `enrollments`, `discount-codes`, `processed-stripe-events` | `src/modules/commerce/**`, `src/app/api/{cart,checkout,stripe,sessions,orders}/**`, `src/lib/stripe.ts` | backend-engineer / **Opus** for seat + webhook logic |
| `scheduling` | `waitlist-entries`, `reminder-deliveries` (CCR-W3-5) | `src/modules/scheduling/**`, `src/app/api/{waitlist,enrollments}/**` | backend-engineer / Sonnet |
| `learning` | `lesson-progress`, `certificates`, `comments` | `src/modules/learning/**`, `src/app/api/{progress,certificates,comments,materials}/**` (materials route moved from catalog, CCR-W3-6) | backend-engineer / Sonnet |
| `video` | — | `src/modules/video/**`, `src/app/api/video/**` | backend-engineer / Sonnet |
| `desserts` | `dessert-flavours`, `desserts`, `dessert-orders`, global `dessert-settings` | `src/modules/desserts/**`, `src/app/api/dessert-checkout/**` | backend-engineer |
| `quotes` | `cake-requests`, `cake-request-photos`, global `cake-form-settings` | `src/modules/quotes/**`, `src/app/api/cake-requests/**` | backend-engineer |
| `notifications` | — | `src/modules/notifications/**` (React Email templates, `.ics`, send) | backend-engineer / Sonnet |
| `ui` | — | `src/styles/**`, `src/components/ui/**` (shadcn), `src/components/layout/**` | frontend-architect / Sonnet |
| `storefront` | — | `src/app/(frontend)/[locale]/(site)/**`, `src/components/storefront/**`, `src/app/sitemap.ts`, `src/app/robots.ts` | frontend-architect / Sonnet |
| `portal` | — | `src/app/(frontend)/[locale]/account/**`, `src/app/(frontend)/[locale]/auth/**`, `src/components/portal/**`, `src/app/manifest.ts`, `public/sw.js` | frontend-architect / Sonnet |
| `admin-ext` | — | `src/admin/**` (custom Payload admin views/components: session attendees, attendance) | backend-engineer / Sonnet |
| `i18n-messages` | — | `src/i18n/messages/{fr,en}.json` — **shared file**. Each module adds keys only under its own namespace (`catalog.*`, `commerce.*`, …). Never edit another namespace. | all |
| `quality` | — | `apps/web/e2e/**`, `apps/web/test/**` (shared fixtures, db test helpers), `lighthouserc.json` | tester / e2e-runner / Sonnet |

`payload.config.ts` (owned by `platform`) imports collections **only** through each module's exported array:
`import { catalogCollections, catalogGlobals } from '@/modules/catalog'`. Adding a collection to your own module does not require touching `payload.config.ts`.

Job tasks follow the same pattern (CCR-W2-5): a module that runs Payload jobs exports `<module>JobTasks: TaskConfig[]` from its `index.ts` (e.g. `commerceJobTasks`, `notificationsJobTasks`), and `payload.config.ts` composes `jobs.tasks` from those arrays. Adding a task slug to your array changes the jobs enum → it is a migration (§7, one migration owner per batch).

Routine lint, format or rename fixes in any path → Haiku, after an orchestrator OK.

---

## 2. Shared types (canonical)

Generated Payload types (`src/payload-types.ts`) are the source of truth for documents. The domain types below are **module return types** and must not leak Payload internals.

```ts
// src/modules/_shared/types.ts  (owned by platform, read-only for all)
export type Locale = 'fr' | 'en'
export type ID = string | number            // Payload id (postgres: number)
export type ISODate = string
export type Money = { amount: number; currency: 'cad' }  // amount in cents

export type CourseFormat = 'in_person' | 'online'
export type EntitlementSource = 'purchase' | 'gift' | 'manual' | 'membership'

export type ModuleError =
  | { code: 'NOT_FOUND'; entity: string }
  | { code: 'FORBIDDEN' }
  | { code: 'SOLD_OUT'; sessionId: ID }
  | { code: 'HOLD_EXPIRED'; holdId: ID }
  | { code: 'VALIDATION'; issues: { path: string; message: string }[] }
  | { code: 'CONFLICT'; reason: string }
  | { code: 'UPSTREAM'; service: 'stripe' | 'resend' | 'video'; message: string }

export type Result<T> = { ok: true; data: T } | { ok: false; error: ModuleError }
```

Every route handler maps `ModuleError` → HTTP status and a **localized** message key (`errors.<code>`). Error envelope:

```ts
type ApiResponse<T> = { ok: true; data: T } | { ok: false; error: { code: ModuleError['code']; messageKey: string; details?: unknown } }
```

---

## 3. Data model (collections)

`L` = localized field. All collections have `createdAt` and `updatedAt`. Indexes are listed explicitly where they matter for correctness.

### 3.1 catalog
| Collection | Key fields |
|------------|-----------|
| `courses` | `title` L, `slug` L unique, `format: CourseFormat`, `summary` L, `description` L (lexical), `level: 'beginner'\|'intermediate'\|'advanced'`, `durationMinutes`, `price: number` (cents, CAD, tax-exclusive), `heroImage → media`, `gallery[] → media`, `lessons[] → lessons` (online, ordered), `materials[] → materials`, `status: 'draft'\|'published'\|'archived'` (Payload drafts enabled), `stripeProductId` (readonly), `stripePriceId` (readonly), `stripeSyncStatus: 'pending'\|'synced'\|'error'`, `stripeSyncError`, `seo { title L, description L, image }`, `certificateEnabled: boolean` |
| `sessions` | `course → courses` (in_person only), `startsAt`, `endsAt` (stored UTC, displayed America/Toronto), `location { name, address, city, postalCode, mapsUrl }` L name, `level` (override), `capacity: int ≥ 1`, `status: 'scheduled'\|'cancelled'\|'completed'`, `notes` L. Index `(course, startsAt)` |
| `lessons` | `course → courses`, `title` L, `order: int`, `body` L (lexical), `video { provider: 'mux'\|'bunny'\|'fake', assetId, playbackId?, durationSec, uploadId?, status: 'none'\|'preparing'\|'ready'\|'errored' }` (no URLs; `uploadId`/`status` CCR-W3-1), `materials[] → materials`, `isPreview: boolean` (free preview, still no public video URL — preview uses a signed URL too) |
| `materials` | `title` L, `file → media` (private bucket prefix), `kind: 'recipe'\|'pdf'\|'other'`, `locale?: Locale` |
| `products` | `title` L, `slug` L, `description` L, `images[] → media`, `priceDisplay` L (text), `externalUrl?`, `status` — **display only** |
| `pages` | `title` L, `slug` L, `layout: Block[]` (blocks: `hero`, `gallery`, `testimonials`, `cta`, `richText`), `seo` |
| `media` | upload to R2. `alt` L. `access.read`: public for images; `materials` files are served via the signed route `/api/materials/:id` (access-checked) |
| global `site-settings` | `chargeTaxes` (boolean, default false, admin only for edits, applies to classes and desserts), `communityUrl?`, `maxSeatsPerPurchase` (int, default **4**, min 1, max 10 hard cap — staff-editable; D9 / CCR-W2-6), `holdMinutes` (default 15), `waitlistNotifyCount` (default 3), `reminderOffsetsHours` (default `[48, 24]`), `contactEmail`, `legal { termsPage, privacyPage, cancellationPage }` |
| global `cancellation-policy` | `tiers: { minHoursBefore: number; outcome: 'refund'\|'credit'\|'none'; percent: number }[]` sorted desc, `customerCanSelfCancel: boolean` |

### 3.2 identity
| Collection | Key fields |
|------------|-----------|
| `users` (auth, local strategy) | `name`, `role: 'admin'\|'staff'`. `admin.user` collection |
| `customers` (auth, `disableLocalStrategy: true`, custom strategy) | `email` unique, `firstName`, `lastName`, `phone?`, `preferredLocale: Locale` (default `fr`), `stripeCustomerId?`, `marketingConsent: boolean` (Law 25), `dietaryNotes?`, `sessionVersion: number` (default 0, `saveToJWT`, admin-hidden, no client write access; incremented by logout) |
| `magic-link-tokens` | `customer → customers`, `tokenHash` unique, `expiresAt`, `usedAt?`, `requestIp`, `next?`. Admin-hidden |
| `auth-rate-limits` | `scope: 'email'\|'ip'`, `keyHash` (SHA-256 of email or IP). Index `(scope, keyHash, createdAt)`. No relations. Admin-hidden, Local API only (create/update/delete denied; read admin). One row per magic-link request; rows older than 24 h are pruned |

### 3.3 access
| Collection | Key fields |
|------------|-----------|
| `entitlements` | `customer → customers`, `course → courses`, `source: EntitlementSource`, `sourceRef: string` (orderId \| userId \| giftId \| membershipId), `validFrom`, `validUntil?` (null = no expiry), `revokedAt?`, `revokedReason?`, `grantedBy → users?`. **UNIQUE `(customer, course, source, sourceRef)`**. Multi-seat purchase: one `purchase` entitlement **per attendee customer** (same `sourceRef` = orderId); per-seat cancellation revokes only that attendee's row |

### 3.4 commerce
| Collection | Key fields |
|------------|-----------|
| `orders` | `number` (human, `CFF-000123`), `customer → customers`, `email`, `locale`, `status: 'pending'\|'paid'\|'refunded'\|'partially_refunded'\|'cancelled'`, `items: { course, session?, quantity, unitAmount, description }[]` (Wave 2: exactly one item; `quantity` 1..`maxSeatsPerPurchase` for in-person, 1 for online), `subtotal`, `discountTotal`, `taxGst`, `taxQst`, `total`, `currency: 'cad'`, `stripeCheckoutSessionId` **UNIQUE**, `stripePaymentIntentId?`, `stripeInvoiceId?`, `invoicePdfUrl?`, `promotionCode?`, `paidAt?`, `refunds: { stripeRefundId, amount, reason, at, enrollment? → enrollments }[]` (`enrollment` set when the refund is for one seat — copied from Stripe refund `metadata.enrollmentId`; CCR-W2-6). `customer` = the **buyer** |
| `seat-holds` | `session → sessions`, `quantity` (= seats held, N ≥ 1, one row per cart), `cartToken`, `customerEmail?` (buyer; **required when quantity > 1**), `attendees: { firstName, lastName, email }[]` (guests only, length = quantity − 1, position i ↔ `attendeeIndex` i+1; CCR-W2-6), `stripeCheckoutSessionId?`, `status: 'active'\|'converted'\|'expired'\|'released'`, `expiresAt`. Index `(session, status, expiresAt)`. PII retention: `attendees` emptied on non-active holds whose `expiresAt` < now − 7 days (by `expireStaleHolds`) |
| `enrollments` | One row **per attendee seat**. `session → sessions`, `customer → customers` (the **attendee**: buyer at index 0, each guest's own light customer at 1..N−1), `order → orders`, `attendeeIndex: int` (0..quantity-1; 0 = buyer), `attendeeName?` (snapshot of the name entered/known at purchase; set for every row), `seatAmount?: int` (cents, this seat's share of `order.total` incl. tax and discount: `floor(total / N)`, remainder cents on index 0; Σ = `order.total`; basis for per-seat partial refund/credit under D1; CCR-W2-6), `status: 'confirmed'\|'cancelled'\|'refunded'` (per seat), `attendance: 'unknown'\|'present'\|'absent'`, `cancelledAt?`, `cancellationOutcome?`. **UNIQUE `(order, session, attendeeIndex)`**. Attendee email = `customer.email` (no email snapshot; customer email immutable in MVP) |
| `discount-codes` | `code` unique, `kind: 'percent'\|'amount'`, `value`, `maxRedemptions?`, `expiresAt?`, `appliesTo[] → courses?`, `active`, `stripeCouponId`, `stripePromotionCodeId`, `personalFor → customers?` (credits) |
| `processed-stripe-events` | `eventId` **UNIQUE**, `type`, `processedAt`, `outcome: 'applied'\|'skipped'\|'refunded'\|'error'`, `note?` |

### 3.5 scheduling
| `waitlist-entries` | `session`, `customer?`, `email`, `locale`, `status: 'waiting'\|'notified'\|'converted'\|'expired'\|'removed'`, `notifiedAt?`. UNIQUE `(session, email)` |
| `reminder-deliveries` (CCR-W3-5) | `enrollment → enrollments`, `offsetHours: int ≥ 1`, `sentAt`, `jobId?`. **UNIQUE `(enrollment, offsetHours)`** (exactly-once reminders). Local API only; admin hidden |

### 3.6 learning
| Collection | Key fields |
|------------|-----------|
| `lesson-progress` | `customer`, `lesson`, `course`, `completed: boolean`, `completedAt?`, `positionSec`. **UNIQUE `(customer, lesson)`** |
| `certificates` | `customer`, `course`, `verificationCode` UNIQUE (10 chars Crockford base32), `issuedAt`, `locale`, `customerNameSnapshot`, `courseTitleSnapshot { fr, en }`. UNIQUE `(customer, course)` |
| `comments` | `lesson`, `customer`, `body` (plain text ≤ 2000), `status: 'pending'\|'approved'\|'rejected'`, `moderatedBy → users?`, `parent → comments?` (one level) |

### 3.6a quotes

- `cake-requests` stores name, phone, email, eventType (settings key), eventTypeOther?, eventDate (YYYY-MM-DD), guests (positive integer), idea (1–3000 characters), photos[] → cake-request-photos, locale, status (new, quoted, won, lost), internalNotes? and hidden ownerSent/customerSent delivery markers.
- `cake-request-photos` holds private uploads under the matching R2 prefix. JPEG, PNG and WebP inputs are re-encoded as WebP without metadata.
- `cake-form-settings` defaults to disabled. Fields are enabled, notifyEmail? (falls back to site contactEmail), eventTypes[] { key, label L }, minNoticeDays (7), maxPhotos (3, cap 5), intro L and confirmationText L.

### 3.6b desserts

- `dessert-flavours` stores name L and active.
- `desserts` stores title L, unique slug L, description L, images[] → media, variants[] { flavour → dessert-flavours, size? L, price, active }, allergens? L and status (draft or published). All money fields store CAD cents.
- `dessert-settings` stores orderingOpen (default false), notifyEmail (required while open), pickupDays and deliveryDays (Sunday “0” through Saturday “6”), pickupWindows and deliveryWindows (key, label L, start and end in Montréal HH:MM), showHours, deliveryArea (postal prefixes), deliveryFee, pickupAddress L, noticeHours, ordersPerWindow (null means unlimited), minimumOrder, horizonDays, closedDates (YYYY-MM-DD), refundNoticeHours, dessertTaxCategory? and deliveryTaxCategory?.

- `dessert-orders` stores a unique number (CFF-D-000123), cart token digest, contact (name, email, phone), locale, lines (dessertId, variantId, name, flavour, size, quantity, unitPrice), method, date, window (key, label, start, end), pickupAddress or delivery address and postalCode, deliveryFee, taxGst, taxQst, total, reservedUntil, status, Stripe Checkout session, PaymentIntent and invoice IDs, invoice PDF URL and refunds (stripeRefundId, amount, reason, date). Values are snapshots. Pending totals exclude Stripe tax until settlement. Paid, ready, completed and unexpired pending orders count against capacity. Cancelled, refunded and expired orders release it.

- Staff and admins open `/admin/dessert-prep?date=YYYY-MM-DD` from the dashboard. The default is today in Montréal. Paid and ready snapshots contribute quantities by dessertId and variantId. Completed orders remain in their sold start/end group. Actions PATCH the displayed next status through the existing collection access and locked transition check.
- `withOrderAdmin(collection)` applies date sorting and read-only CAD field and cell renderers to dessert orders in the Payload config. REST and storage amounts remain integer cents.

- The admin-only UI field `staffRefund` calls `cancelDessertOrder(id)` after confirmation. Staff and admins may cancel paid or ready orders regardless of notice hours. The action commits cancellation first, then locks the order, reconciles Stripe refunds and refunds the outstanding balance with a stable PaymentIntent key. A cancelled order with a positive total supports retry. A `completed` order with a positive total is refunded in place (“Refund remaining balance”): the action locks the order, reconciles Stripe refunds, refunds only the outstanding balance and saves `completed → refunded` with the refunds in one transaction. It is never `cancelled` in between, and a Stripe or save failure leaves it `completed` and retryable. A `completed` order with a total of 0 returns `invalid` and shows no button. The `paid → ready → completed` rule on the status field is unchanged. Results are `done`, `invalid`, `forbidden` or `retry`.
- Refunding a `completed` order queues one customer email of kind `refunded` (`amount` = what this refund returned, `total` = order total; copy says the order was refunded, not cancelled, and notes earlier refunds when `amount < total`). The email key is shared with the charge.refunded handler, which sends the same kind when it moves a `completed` order to `refunded`, so a race gives one email.
- `getUpcomingDessertOrders(payload, now?, limit = 5)` (module export) returns paid or ready orders dated today (Montréal) or later, by date, window start, then number. The owner dashboard shows them in a “Dessert orders” card (staff only) with links to the order list and prep page; a load failure shows an inline error and leaves the rest of the dashboard. The prep page lists up to 5 next days with paid or ready orders after the shown day, hidden in print. Marking an order `completed` from the prep page asks for confirmation naming the order.
- The Stripe key combines the PaymentIntent, remaining cents and count of all listed refunds, including failed and cancelled attempts. Retry errors log the order ID and error identifiers only.

### 3.7 Access control matrix (Payload `access`)
| Collection | Public | Customer | Staff | Admin |
|-----------|--------|----------|-------|-------|
| dessert-flavours, desserts | module only | module only | read | CRUD |
| dessert-orders | denied | denied | read, paid → ready → completed | same as staff |
| dessert-settings | module only | module only | read | read, update |
| cake-requests | form only | form only | read, update status and internal notes | staff + delete |
| cake-request-photos | — | — | read including file URL | read, delete |
| cake-form-settings | — | — | read | read, update |
| courses, sessions, products, pages, media (images) | read published | read published | CRUD | CRUD |
| lessons, materials | — (only via module functions) | — (only via module functions) | CRUD | CRUD |
| customers | — | read/update self (no email change in MVP) | read, update | CRUD |
| users | — | — | read self | CRUD |
| entitlements | — | read own | read, create `manual` | CRUD |
| orders | — | read own | read | read |
| enrollments | — | read own (`customer = self`; buyer read of guest seats via `order.customer` — W3-09, CCR-W3-4) | read, update attendance | CRUD |
| seat-holds, processed-stripe-events, magic-link-tokens, reminder-deliveries | — | — | read | read |
| comments | read `approved` | create, read approved + own | moderate | CRUD |
| lesson-progress, certificates | — | read own (writes only via module) | read | CRUD |

---

## 4. Module public surfaces (`index.ts` exports)

Signatures are binding. Implementations may add internals but not change these.

```ts
// @/modules/catalog
export const catalogCollections: CollectionConfig[]
export const catalogGlobals: GlobalConfig[]
export function getPublishedCourse(slug: string, locale: Locale): Promise<CourseView | null>
export function listPublishedCourses(locale: Locale, filter?: { format?: CourseFormat }): Promise<CourseCard[]>
export function getSessionView(sessionId: ID, locale: Locale): Promise<SessionView | null>   // CCR-W2-1; no availability
//   { id, courseId, courseSlug, courseTitle, startsAt, endsAt, location {name,address,city,postalCode?,mapsUrl?}, capacity, status }
// getSessionWithAvailability — REMOVED (CCR-W2-1): storefront composes getSessionView / CourseView.upcomingSessions
// with commerce.getAvailableSeats(sessionId). Catalog never imports commerce.
export function getCourseCommerceRecord(courseId: ID): Promise<CourseCommerceRecord | null>  // CCR-W2-1; PUBLISHED version only
//   { id, format, status, price /*cents*/, title: {fr,en}, summary: {fr,en}, slug: {fr,en},
//     stripeProductId: string|null, stripePriceId: string|null, stripeSyncStatus, heroImageUrl?: string }
export function recordCourseStripeSync(courseId: ID, patch: { status: 'pending'|'synced'|'error'; productId?: string; priceId?: string; error?: string | null }): Promise<void>
//   CCR-W2-1; writes only the 4 sync fields with context { skipStripeSync: true }; never publishes drafts
export function getSiteSettings(): Promise<SiteSettings>   // empty global → defaults of §3.1 (maxSeatsPerPurchase 4)
export function getCancellationPolicy(): Promise<CancellationPolicy>
// CCR-W3-1 (W3-07) — server-only seams for portal/learning/video/scheduling:
export function listCoursesByIds(ids: ID[], locale: Locale): Promise<CourseCard[]>        // published only, input order kept, unknown dropped
export function getCourseLessonsContent(courseId: ID, locale: Locale): Promise<LessonContent[]>  // published course only, ordered by `order`
export type LessonContent = { id: ID; courseId: ID; title: string; order: number; isPreview: boolean; body: RichTextDoc | null
  video: { status: 'none'|'preparing'|'ready'|'errored'; durationSec: number | null } | null   // never assetId/playbackId
  materials: { id: ID; title: string; kind: 'recipe'|'pdf'|'other'; locale: Locale | null }[] }
export function getLessonVideoRef(lessonId: ID): Promise<LessonVideoRef | null>
export type LessonVideoRef = { lessonId: ID; courseId: ID; courseStatus: 'draft'|'published'|'archived'; isPreview: boolean
  provider: 'mux'|'bunny'|'fake' | null; assetId: string | null; playbackId: string | null; uploadId: string | null
  status: 'none'|'preparing'|'ready'|'errored'; durationSec: number | null }
export function recordLessonVideo(lessonId: ID, patch: LessonVideoPatch): Promise<void>   // writes lessons.video.* only; never publishes drafts
export type LessonVideoPatch = Partial<Pick<LessonVideoRef, 'provider'|'assetId'|'playbackId'|'uploadId'|'durationSec'>> & { status: LessonVideoRef['status'] }
export function getMaterialDownload(materialId: ID): Promise<MaterialDownload | null>
export type MaterialDownload = { id: ID; courseIds: ID[] /* via course.materials or lesson.materials */; storageKey: string; filename: string; mimeType: string }
export function listSessionsStartingBetween(from: Date, to: Date): Promise<SessionView[]>   // status 'scheduled', [from, to)

// @/modules/identity
export const identityCollections: CollectionConfig[]
export function requestMagicLink(i: { email: string; locale: Locale; next?: string; ip: string }): Promise<Result<void>>
export function verifyMagicLink(token: string): Promise<Result<{ customerId: ID; setCookie: string; next: string }>>
export function getCurrentCustomer(headers: Headers): Promise<CustomerView | null>
export function requireCustomer(headers: Headers, opts?: { next?: string }): Promise<CustomerView>  // throws → redirect to localized login (/fr/connexion, /en/auth/login) (CCR-W3-9)
// Sessions: the customers JWT carries `sessionVersion`; the strategy rejects a token whose version != customer.sessionVersion.
// `POST /api/auth/logout` increments it, revoking every device of that customer (no per-device sessions).
export function upsertCustomerByEmail(i: { email: string; locale: Locale; firstName?: string; lastName?: string }): Promise<CustomerView>
//   existing customer (normalized email) → returned UNCHANGED (names/locale never overwritten); else created. Race-safe.
//   Used for buyers AND guest attendees ("light accounts": no password, log in via magic link).
export function consumeRateLimit(i: { scope: 'ip' | 'email'; namespace: string; key: string; limit: number; windowSeconds: number }):
  Promise<{ allowed: boolean; retryAfterSeconds: number }>   // CCR-W2-2; reuses auth-rate-limits, keyHash = sha256(`${namespace}:${normalizedKey}`), no schema change
export function isStaff(user: unknown): boolean
// CCR-W3-2 (W3-07):
export function updateCustomerProfile(customerId: ID, patch: { firstName?: string; lastName?: string; phone?: string | null
  preferredLocale?: Locale; marketingConsent?: boolean; dietaryNotes?: string | null }): Promise<Result<CustomerView>>  // email immutable
// CCR-W3-9: CustomerView gains `dietaryNotes?: string | null` (profile prefill); `""`/null on updateCustomerProfile clears it. No schema change.
// Magic-link email URL uses the localized pathname: /fr/connexion/verifier?token=… · /en/auth/verify?token=…

// @/modules/access
export const accessCollections: CollectionConfig[]
export function hasActiveEntitlement(customerId: ID, courseId: ID, at?: Date): Promise<boolean>
export function listActiveEntitlements(customerId: ID): Promise<EntitlementView[]>
export function grantEntitlement(i: { customerId: ID; courseId: ID; source: EntitlementSource; sourceRef: string; validFrom?: Date; validUntil?: Date | null; grantedBy?: ID; tx?: TxContext }): Promise<Result<EntitlementView>> // idempotent on unique key
export function revokeEntitlement(i: { customerId: ID; courseId: ID; source: EntitlementSource; sourceRef: string; reason: string; tx?: TxContext }): Promise<Result<void>>

// @/modules/commerce
export const commerceCollections: CollectionConfig[]
export function getAvailableSeats(sessionId: ID, tx?: TxContext): Promise<number>
//   capacity − confirmed enrollments − Σ quantity of holds (status 'active' AND expiresAt > now())
export function createCheckout(i: { cart: CartLine[]; locale: Locale; customerEmail?: string; cartToken: string }): Promise<Result<{ checkoutUrl: string; holdIds: ID[]; holdExpiresAt: ISODate }>>
//   Wave 2: exactly one line. quantity 1..maxSeatsPerPurchase (in-person), 1 (online). quantity > 1 ⇒ customerEmail required,
//   attendees.length === quantity − 1, guest emails distinct from each other and from customerEmail (case-insensitive) → else VALIDATION.
//   One hold row with quantity N, all-or-nothing in the locked tx: available < N → SOLD_OUT (no partial hold).
export function releaseCartHolds(cartToken: string): Promise<{ released: number }>   // CCR-W2-4
export function handleStripeEvent(rawBody: string, signature: string): Promise<Result<{ outcome: 'applied' | 'skipped' | 'refunded' }>>
export function refundOrder(i: { orderId: ID; amount?: number; reason: string; enrollmentId?: ID }): Promise<Result<void>>
//   enrollmentId (CCR-W2-6): per-seat refund; sent as Stripe refund metadata so charge.refunded links refunds[].enrollment.
//   Wave 2 never passes it; W3 cancellation does.
export function issueCreditCode(i: { customerId: ID; amount: number; reason: string }): Promise<Result<{ code: string }>>
export function expireStaleHolds(now?: Date): Promise<{ expired: number; checkoutSessionsExpired: number }>
export function listAttendees(sessionId: ID): Promise<AttendeeRow[]>
export function syncCourseToStripe(courseId: ID): Promise<Result<{ productId: string; priceId: string }>>  // called by catalog afterChange hook via job
export const commerceJobTasks: TaskConfig[]   // CCR-W2-4/5; = [...syncJobTasks]
export type AttendeeInput = { firstName: string; lastName: string; email: string }   // CCR-W2-6; guest seat (index ≥ 1)
export type CartLine = { courseId: ID; sessionId?: ID; quantity: number; attendees?: AttendeeInput[] }  // attendees = guests only, buyer is always attendee #0
export type AttendeeRow = { enrollmentId: ID; attendeeIndex: number; isBuyer: boolean; firstName: string; lastName: string; email: string;
  phone?: string; dietaryNotes?: string; bookedBy: { name: string; email: string }; orderNumber: string;
  enrollmentStatus: 'confirmed' | 'cancelled' | 'refunded'; attendance: 'unknown' | 'present' | 'absent'; paidAt: ISODate
  locale: Locale /* CCR-W3-4: attendee preferredLocale, for reminders */ }
// CCR-W3-4 (W3-09) — seat operations (sub-barrel commerce/seats). Policy is scheduling's; commerce executes.
export type EnrollmentView = { id: ID; sessionId: ID; courseId: ID; orderId: ID; orderNumber: string; buyerCustomerId: ID
  attendeeCustomerId: ID; attendeeIndex: number; attendeeName: string | null; seatAmount: number; refundedAmount: number
  status: 'confirmed' | 'cancelled' | 'refunded'; attendance: 'unknown' | 'present' | 'absent'
  cancelledAt: ISODate | null; cancellationOutcome: 'refund' | 'credit' | 'none' | null
  isOwnSeat: boolean /* relative to the customer asked about */; bookedByMe: boolean }
export function getEnrollmentView(enrollmentId: ID, forCustomerId?: ID): Promise<EnrollmentView | null>
export function listCustomerEnrollments(customerId: ID): Promise<EnrollmentView[]>   // own seats + seats in orders I bought
export type OrderSummary = { id: ID; number: string; status: 'paid'|'refunded'|'partially_refunded'|'cancelled'|'pending'; paidAt: ISODate | null
  total: number; currency: 'cad'; items: { courseId: ID; sessionId?: ID; quantity: number; description: string }[]; hasReceipt: boolean }
export function listCustomerOrders(customerId: ID): Promise<OrderSummary[]>          // buyer's orders, newest first
export function executeSeatCancellation(i: { enrollmentId: ID; outcome: 'refund' | 'credit' | 'none'; amount: number; by: 'customer' | 'staff'; actorId: ID; reason: string }):
  Promise<Result<{ enrollmentStatus: 'cancelled' | 'refunded'; refundRequested: boolean; creditCode?: string; creditExpiresAt?: ISODate }>>
//   tx: lock enrollment, must be confirmed (else CONFLICT — except retry of a pending refund), mark cancelled + outcome, revoke that attendee's
//   purchase entitlement, credit → personal discount code for the BUYER (single use, +365 d) in the same tx; commit; refund → refundOrder({ orderId,
//   amount, enrollmentId }) with Stripe idempotency key `seat-cancel-<enrollmentId>`. amount ≤ seatAmount − refundedAmount (else VALIDATION).
//   Stripe failure → UPSTREAM; re-call retries the refund only. charge.refunded with refunds[].enrollment → that enrollment 'refunded'.
export function setEnrollmentAttendance(i: { enrollmentId: ID; attendance: 'present' | 'absent' | 'unknown'; staffId: ID }): Promise<Result<void>>
// issueCreditCode (above) implemented by W3-09: code `CFF-CR-XXXXXXXX`, kind amount, maxRedemptions 1, personalFor customer, expiresAt +365 d.

// @/modules/scheduling
export const schedulingCollections: CollectionConfig[]
export function joinWaitlist(i: { sessionId: ID; email: string; locale: Locale }): Promise<Result<void>>   // duplicate → ok (no enumeration)
export function onSeatReleased(sessionId: ID): Promise<void>   // W3: notifies next waitlistNotifyCount 'waiting' entries FIFO, each once
export function cancelEnrollment(i: { enrollmentId: ID; by: 'customer' | 'staff'; actorId: ID /* CCR-W3-5 */ }): Promise<Result<{ outcome: 'refund' | 'credit' | 'none'; amount: number }>>
//   customer actor must be the seat's BUYER (Q11); policy tiers from catalog.getCancellationPolicy; executes via commerce.executeSeatCancellation;
//   then cancellation-confirmation emails (buyer + guest attendee) and onSeatReleased.
export function previewCancellation(i: { enrollmentId: ID; actorCustomerId?: ID }): Promise<Result<{ allowed: boolean
  reason?: 'NOT_BUYER' | 'SELF_CANCEL_DISABLED' | 'SESSION_STARTED' | 'NOT_CONFIRMED'; outcome: 'refund' | 'credit' | 'none'
  percent: number; amount: number; hoursBefore: number }>>   // CCR-W3-5
export function sendDueReminders(now?: Date): Promise<{ sent: number }>   // exactly-once per (enrollment, offset) via reminder-deliveries; buyer + guests
export function markAttendance(i: { enrollmentId: ID; attendance: 'present' | 'absent' | 'unknown'; staffId: ID }): Promise<Result<void>>

// @/modules/learning
export const learningCollections: CollectionConfig[]
export function getCoursePlayer(customerId: ID, courseSlug: string, locale: Locale): Promise<Result<CoursePlayerView>> // FORBIDDEN without entitlement
export function recordProgress(i: { customerId: ID; lessonId: ID; completed?: boolean; positionSec?: number }): Promise<Result<{ courseCompleted: boolean }>>
export function issueCertificateIfComplete(customerId: ID, courseId: ID): Promise<Result<CertificateView | null>>
export function renderCertificatePdf(certificateId: ID, locale: Locale): Promise<Buffer>
export function verifyCertificate(code: string): Promise<CertificatePublicView | null>
export function postComment(i: { customerId: ID; lessonId: ID; body: string; parentId?: ID }): Promise<Result<void>>
// CCR-W3-6 (W3-03a / W3-04):
export type CoursePlayerView = { courseId: ID; slug: string; title: string; certificateEnabled: boolean
  lessons: (LessonContent & { completed: boolean; positionSec: number })[]; progress: { completed: number; total: number }
  certificate: CertificateView | null }
export type CertificateView = { id: ID; courseId: ID; courseTitle: string; verificationCode: string; issuedAt: ISODate }
export type CertificatePublicView = { code: string; customerName: string; courseTitle: { fr: string; en: string }; issuedAt: ISODate }
export function getCourseProgressSummaries(customerId: ID, locale: Locale): Promise<{ courseId: ID; slug: string; title: string
  completedLessons: number; totalLessons: number; nextLessonId: ID | null; completed: boolean; certificateId: ID | null }[]>
export function listCustomerCertificates(customerId: ID, locale: Locale): Promise<CertificateView[]>
export type CommentView = { id: ID; body: string; authorDisplay: string; createdAt: ISODate; status: 'approved' | 'pending' | 'rejected'
  isOwn: boolean; replies: CommentView[] }   // no emails, no customer ids
export function listLessonComments(i: { lessonId: ID; customerId: ID }): Promise<Result<CommentView[]>>
// Certificates are issued synchronously by recordProgress on completion (no `issue-certificate` job); online courses only (Q15).

// @/modules/video
export interface VideoProvider {   // DISCOVERY §5 + CCR-W3-7
  readonly name: 'mux' | 'bunny' | 'fake'
  getPlayback(i: { assetId: string; playbackId?: string; viewerId: string; ttlSeconds: number }): Promise<{ url: string; posterUrl?: string; expiresAt: string }>
  createUpload(i: { lessonId: string }): Promise<{ uploadUrl: string; uploadId: string }>
  getAsset(assetIdOrUploadId: string): Promise<{ assetId: string; playbackId?: string; status: 'preparing' | 'ready' | 'errored'; durationSec?: number }>
  verifyWebhook(rawBody: string, headers: Headers): Promise<Result<VideoWebhookEvent>>
}
export type VideoWebhookEvent = { type: 'upload.asset_created' | 'asset.ready' | 'asset.errored' | 'ignored'; lessonId?: string; uploadId?: string
  assetId?: string; playbackId?: string; durationSec?: number }
export function getVideoProvider(): VideoProvider | null   // null when VIDEO_PROVIDER=none
export function getLessonPlayback(i: { customerId: ID; lessonId: ID }): Promise<Result<{ url: string; posterUrl?: string; expiresAt: ISODate }>>
//   entitlement required; isPreview lessons → any signed-in customer (Q13); TTL 3600 s; none → UPSTREAM 'video'.
//   VIDEO_PROVIDER: mux | bunny (adapter not built) | fake (non-prod; needs VIDEO_FAKE_ALLOWED=true) | none.

// @/modules/quotes
export const quotesCollections: CollectionConfig[]
export const quotesGlobals: GlobalConfig[]
export const quotesJobTasks: TaskConfig[] // cake-request-notify { requestId } queued in the request transaction
// Server-only projection. The global stays staff-only. Never returns notifyEmail or row IDs.
export function getCakeFormView(locale: 'fr' | 'en'): Promise<
  | { enabled: false; contactEmail: string | null }
  | { enabled: true; contactEmail: string | null; eventTypes: { key: string; label: string }[]
      minNoticeDays: number; maxPhotos: number; intro: string | null; confirmationText: string }
>
export function handleCakeRequest(request: Request): Promise<Response>
export function seedCakeForm(payload: Payload): Promise<void>
export const photoPrefix: string

// @/modules/desserts
export const dessertsCollections: CollectionConfig[]
export const dessertsGlobals: GlobalConfig[]
export type BookedCounts = Partial<Record<'pickup' | 'delivery', Record<string, Record<string, number>>>> // method → local date → key
// Returns pickup and delivery arrays of { date, windows } through today + horizonDays inclusive.
// Notice uses elapsed hours to the first occurrence of a start. Nonexistent endpoints are skipped.
export function availableDates(settings: Schedule, booked: BookedCounts, now: Date): Availability
export function inDeliveryArea(postalCode: string, area?: string[] | null): boolean
// Published only. Each result has id, slug, title, description, allergens, images (url, alt)
// and active variants (id, flavour { id, name }, size, price) with active flavours.
export function getDesserts(locale: 'fr' | 'en', slug?: string): Promise<PublicDessert[]>
// orderingOpen and earliest { pickup, delivery } (YYYY-MM-DD or null). When open, also
// pickupAddress, deliveryFee, minimumOrder, refundNoticeHours, showHours, deliveryArea,
// pickup and delivery dates with window key and label, plus start and end when showHours.
export function getDessertSettings(locale: 'fr' | 'en', booked: BookedCounts, now?: Date): Promise<PublicDessertSettings>
export function getBookedCounts(now?: Date): Promise<BookedCounts>
// Same counts, without the unexpired pending reservation of this cart cookie (null → same as getBookedCounts).
// Used for the dates shown to that customer: after a cancelled payment their own hold must not show a window as full.
export function getBookedCountsFor(cartToken: string | null, now?: Date): Promise<BookedCounts>
// State of the newest order of this cart cookie, for the cart page: status and session id only, nothing personal.
// paid = paid, ready or completed (sessionId set); pending = still waiting for the payment event; none = no order,
// or expired, cancelled or refunded.
export function getLatestOrderState(cartToken: string | null): Promise<{ state: 'paid' | 'pending' | 'none', sessionId: string | null }>
// Confirmation read. Returns the order only when the Stripe session id matches an order AND the cart cookie's digest
// matches it; otherwise null (also for cancelled and expired orders). status is paid (paid, ready, completed), pending or
// refunded. window has start and end only when showHours. tax is 0 while pending.
export function getDessertConfirmation(sessionId: string | null | undefined, cartToken: string | null, locale: 'fr' | 'en'): Promise<DessertConfirmation | null>
export function dessertCheckout(body: unknown, token: string): Promise<{ checkoutUrl: string, reservedUntil: string }> // throws CheckoutError(code, status)
export function isDessertEvent(event: Stripe.Event): boolean
export function prepareDessertEvent(event: Stripe.Event): Promise<(scope: TxScope) => Promise<{ outcome: 'applied' | 'skipped' | 'refunded', note?: string }>>
export function seedDesserts(payload: Payload): Promise<void>

// @/modules/notifications
export type EmailTemplate =
  | 'magic-link' | 'order-confirmation' | 'enrollment-confirmation' | 'reminder'
  | 'waitlist-seat-available' | 'cancellation-confirmation' | 'refund-issued'
  | 'oversell-refund' | 'certificate-issued' | 'comment-approved'
  | 'cake-request-owner' | 'cake-request-received'
  | 'dessert-order'
// dessert-order has number and total. Paid and owner messages include lines, method, date,
// window, address, delivery fee and both taxes. Owner copy is Spanish and includes contact.
// Dates use UTC and the reader’s language. New owner jobs include orderId for the admin link.
// Oversell, cancellation and refunded notices use the customer locale. Refunded adds amount (cents).
// cake-request-owner receives the submitted fields and adminUrl. Spanish, photos attached, replyTo = customer.
// The job formats the calendar date in Spanish and uses Spanish names for active default keys,
// the localized settings label for custom events and the stored key for removed events.
// cake-request-received receives name and localized confirmationText (FR or EN).
// CCR-W3-3 (W3-08): EmailData for the remaining templates (URLs built by the sender, absolute + localized):
//   'reminder': { attendeeFirstName?: string; courseTitle: string; sessionStartsAt: ISODate; sessionEndsAt: ISODate; location: Location
//                 hoursBefore: number; accountUrl: string; contactEmail?: string }        // .ics via enqueueEmail({ ics })
//   'waitlist-seat-available': { courseTitle: string; sessionStartsAt: ISODate; location: Location; bookUrl: string; removeUrl?: string }
//   'cancellation-confirmation': { recipient: 'buyer' | 'attendee'; attendeeName: string; cancelledByName?: string; courseTitle: string
//                 sessionStartsAt: ISODate; outcome: 'refund' | 'credit' | 'none'; amount: number; currency: 'cad'
//                 creditCode?: string; creditExpiresAt?: ISODate; orderNumber?: string }   // attendee variant renders no amount/code/order
//   'certificate-issued': { customerFirstName?: string; courseTitle: string; verificationCode: string; downloadUrl: string; verifyUrl: string }
//   'comment-approved': { customerFirstName?: string; courseTitle: string; lessonTitle: string; lessonUrl: string }
//   'order-confirmation' and 'enrollment-confirmation' gain optional `accountUrl: string` (login page link, never a token).
export function sendEmail<T extends EmailTemplate>(i: { template: T; to: string; locale: Locale; data: EmailData[T]; attachments?: Attachment[]; replyTo?: string; idempotencyKey: string }): Promise<Result<{ id: string }>>
export function buildIcs(i: { uid: string; title: string; description: string; location: string; startsAt: Date; endsAt: Date; url: string }): string
// CCR-W2-3 (additive):
export type IcsInput = { uid: string; title: string; description: string; location: string; startsAt: ISODate; endsAt: ISODate; url: string }
export type Attachment = { filename: string; content: string /* utf-8 or base64 */; contentType: string }
export function enqueueEmail<T extends EmailTemplate>(i: { template: T; to: string; locale: Locale; data: EmailData[T]; idempotencyKey: string; ics?: IcsInput[]; tx?: TxContext }): Promise<void>
//   queues Payload job 'send-email' with req = tx?.req → rolled back with the caller's transaction
export const notificationsJobTasks: TaskConfig[]   // contains 'send-email'
type Location = { name: string; address: string; city: string; postalCode?: string; mapsUrl?: string }
export type EmailData = {
  'magic-link': { link: string; expiresInMinutes: number }
  'order-confirmation': { orderNumber: string; customerFirstName?: string
    items: { title: string; quantity: number /* CCR-W2-6 */; sessionStartsAt?: ISODate; sessionEndsAt?: ISODate; location?: Location; amount: number
             attendees?: { name: string; email: string }[] /* CCR-W2-6: guests (index ≥ 1) the buyer booked for */ }[]
    subtotal: number; discountTotal: number; taxTotal: number; total: number; currency: 'cad'
    receiptUrl?: string; contactEmail?: string }
  'enrollment-confirmation': { attendeeFirstName?: string; buyerName: string; courseTitle: string   // CCR-W2-6: guest seat notice
    sessionStartsAt: ISODate; sessionEndsAt: ISODate; location: Location; contactEmail?: string }   //   no prices, no receipt, no order PII
  'oversell-refund': { orderNumber: string; courseTitle: string; sessionStartsAt: ISODate; quantity: number /* CCR-W2-6 */; refundAmount: number; currency: 'cad' }
  'refund-issued': { orderNumber: string; refundAmount: number; currency: 'cad'; full: boolean }
  // remaining EmailTemplate members get their data types in Wave 3
}
// Money in cents (formatted fr-CA / en-CA), dates ISO UTC (rendered America/Toronto).
```

`TxContext` = `{ req: PayloadRequest }` carrying Payload's `transactionID`. Raw SQL locks run on the same transaction.

---

## 5. Routes

### 5.1 HTTP API (Next route handlers, `src/app/api/**`)
Unless `SHOP_ENABLED=1`, POST to `/api/dessert-checkout` and `/api/cake-requests` returns 404 before processing. Stripe webhooks remain active.

| Method & path | Owner | Auth | Body / query → response |
|---------------|-------|------|--------------------------|
| `POST /api/admin-search` | admin-ext | staff, Origin check | `{ query: string (2–100), lang?: "es" or "en" }` → `200 [{ kind, total, rows: [{ kind, id, title, detail, address }] }]` (up to six rows per group) |
| `POST /api/auth/magic-link/request` | identity | public, rate-limited (5/email/h, 20/IP/h) | `{ email, locale, next? }` → `200 { ok: true }` always |
| `POST /api/auth/magic-link/verify` | identity | public | `{ token }` → `303` + `Set-Cookie` → `next` |
| `POST /api/auth/logout` | identity | customer | → `303 /{locale}`; clears cookie and revokes all of the customer's sessions (`sessionVersion + 1`) |
| `POST /api/dessert-checkout` | desserts | public, Origin check, 10/IP/h, SHA-256 digest of cart cookie | JSON `{ locale, name, email, phone, method, date, windowKey, address?, postalCode?, lines: { dessertId: number, variantId: string, quantity: number }[] }` → `{ ok: true, data: { checkoutUrl, reservedUntil } }`. Up to 30 lines, 1–99 per variant after merging. Delivery requires street address and full Canadian postal code. Errors use `error.code`. 400 VALIDATION, ADDRESS_REQUIRED, INVALID_POSTAL_CODE. 403 ORDERING_CLOSED or forbidden Origin. 409 DESSERT_UNAVAILABLE, VARIANT_UNAVAILABLE, FLAVOUR_UNAVAILABLE, WINDOW_CLOSED, WINDOW_FULL, WINDOW_TOO_EARLY, UNDER_MINIMUM, OUTSIDE_DELIVERY_AREA. 429 RATE_LIMITED. 502 SESSION_UNAVAILABLE. |
| `POST /api/checkout` | commerce | public (cart token cookie), Origin check, 10/IP/h (`consumeRateLimit` namespace `checkout`) | `{ lines: CartLine[] /* exactly 1 */, locale, email? /* required when quantity > 1 */ }` → `{ checkoutUrl, holdExpiresAt }` \| `400 VALIDATION` (issues with paths e.g. `lines.0.attendees.1.email`) \| `409 SOLD_OUT` (`details: { available }`, informational) \| `429` |
| `POST /api/checkout/release` | commerce | public (cart token cookie), Origin check | → `200 { released }` (no cookie → `0`); releases the cart's active holds and expires their open Checkout sessions (CCR-W2-4) |
| `POST /api/stripe/webhook` | commerce | Stripe signature | raw body → `200` (also on duplicate) |
| `POST /api/cake-requests` | quotes | public, Origin check, 5/IP/h + 3/email/h | multipart ≤ 4 MiB including framing. Required name (≤200), phone (≤64), email (≤254), eventType (≤200), eventDate (Montréal calendar), guests, idea, locale. Include eventTypeOther (≤500) for other, optional repeated photos, leave website empty. → 200 `{ ok: true }` (also for trap), 400 invalid, 403 closed or forbidden, 413 too large, 429 throttled. Errors include `error.messageKey`. Field validation also returns `error.details: { path: string, messageKey: string }[]`, one entry per invalid multipart field (including `photos`), with FR and EN keys under `quotes.errors`. |
| `POST /api/waitlist` | scheduling | public, Origin check, 5/IP/h + 3/email/h | `{ sessionId, email, locale }` → `200 { ok: true }` always on valid input |
| `POST /api/enrollments/:id/cancel` | scheduling | customer (**buyer** of the seat's order) or staff, Origin check | → `{ outcome, amount }` \| `403/404` \| `409 CONFLICT` \| `502 UPSTREAM` (retryable) |
| `POST /api/enrollments/:id/attendance` | scheduling | staff, Origin check | `{ attendance }` → `200` \| `409` — CCR-W3-5 |
| `POST /api/admin-class` | admin | staff, Origin check | `{ id, action: "preview" }` → `{ seats, total, waiting }` (cents), `"cancel"` with matching `preview` → queues session cancellation, `"email"` → `{ sent }` newly notified entries. 409 if unavailable or stale. |
| `GET /api/video/playback?lessonId=` | video | customer + entitlement (preview: any customer) | → `{ url, posterUrl?, expiresAt }` \| `401` \| `403` \| `503` (none); `private, no-store`; 120/customer/h |
| `POST /api/video/webhook` | video | provider signature (`MUX_WEBHOOK_SECRET`; absent → 503) | raw body → `200` (also on replay/unknown lesson) — CCR-W3-7 |
| `POST /api/video/uploads` | video | staff, Origin check | `{ lessonId }` → `{ uploadUrl, uploadId }` — CCR-W3-7 |
| `GET /api/video/uploads/:uploadId?lessonId=` | video | staff | → `{ status, assetId?, durationSec? }` (polls provider, records on lesson) — CCR-W3-7 |
| `GET /api/video/fake`, `PUT /api/video/fake-upload/:id` | video | signed query (fake) / staff | 404 unless `VIDEO_PROVIDER=fake` — CCR-W3-7 |
| `POST /api/progress` | learning | customer + entitlement, Origin check, 600/customer/h | `{ lessonId, completed?, positionSec? }` → `{ courseCompleted, certificateId? }` |
| `GET /api/certificates/:id/pdf?locale=` | learning | customer (owner) | → `application/pdf` |
| `POST /api/comments` | learning | customer + entitlement, Origin check, 10/customer/h | `{ lessonId, body, parentId? }` → `201` (status pending) |
| `GET /api/materials/:id` | **learning** (CCR-W3-6; was catalog) | customer + entitlement for any course containing it, or staff | → `302` to presigned R2 URL (TTL 5 min, `lib/r2.presignR2Get`) \| `404` |
| `GET /api/sessions/:id/attendees.csv` | commerce | staff | → `text/csv` (UTF-8 BOM for Excel FR) |
| `GET /api/orders/:id/receipt` | commerce | customer (owner) or staff | → `302` to Stripe invoice PDF |
| `GET /api/cron/expire-holds` | platform → commerce.expireStaleHolds | `Authorization: Bearer CRON_SECRET` | every 5 min |
| `GET /api/cron/reminders` | platform → scheduling.sendDueReminders | CRON_SECRET | hourly |
| `GET /api/cron/jobs` | platform → `payload.jobs.run()` | CRON_SECRET | every 5 min |

### 5.2 Pages (`src/app/(frontend)/[locale]/…`, translated pathnames)
Unless `SHOP_ENABLED=1`, `/produits` / `/products`, `/desserts` and all their descendants (including cart and thank-you), plus `/gateaux/soumission` / `/cakes/quote`, return 404 in both locales.

| Route (fr / en) | Owner |
|-----------------|-------|
| `/` | storefront |
| `/cours` / `/courses`, `/cours/[slug]` / `/courses/[slug]` | storefront |
| `/produits` / `/products`, `/produits/[slug]` | storefront |
| `/[...slug]` (Payload pages) | storefront |
| `/panier` / `/cart`, `/commande/merci` / `/checkout/success`, `/commande/annulee` / `/checkout/cancelled` | storefront |
| `/desserts`, `/desserts/[slug]`, `/desserts/panier` / `/desserts/cart` (dessert cart, kept in the browser as ids, quantity and last known name; prices come from the server; not indexed) | storefront |
| `/desserts/merci` / `/desserts/thank-you` (`?session_id=`, Stripe's return address; order details only when the session matches and the cart cookie matches the order's digest; dynamic, not indexed; the dessert cart is emptied only for a paid order) | storefront |
| `/certificats/verifier/[code]` / `/certificates/verify/[code]` | storefront |
| `/connexion` / `/auth/login`, `/connexion/verifier` / `/auth/verify` | portal |
| `/compte` / `/account` (the customer's upcoming classes, then owned online courses), `/compte/cours/[slug]` (player), `/compte/cours/[slug]/[lesson]`, `/compte/historique` (past classes), `/compte/recus`, `/compte/profil` | portal |
| `/compte/sessions` / `/account/sessions` | portal: redirects to `/compte` / `/account` (old links keep working) |
| `/admin/**` | Payload (platform) + admin-ext custom views |

### 5.3 Stripe ↔ Payload sync (one-way: Payload → Stripe)

- `courses.afterChange` (status published, or price/title changed) → enqueue job `stripe-sync-course` → `commerce.syncCourseToStripe`. Product upserted with `metadata.payloadCourseId`. If the price changed: new Price, set `default_price`, archive the old one. `stripeSyncStatus` is written back with `context.skipStripeSync = true` to avoid loops.
- Before holding seats, checkout syncs a `pending` or `error` course and reloads it, returning `COURSE_NOT_PURCHASABLE` unless sync succeeds and the published course is `synced` with a Stripe price ID. Sync checks the published price immediately before and after writing `synced` and marks the course `pending` if the price changed.
- `discount-codes.afterChange` → job `stripe-sync-discount` → Coupon + Promotion Code. Deactivating in Payload deactivates in Stripe.
- Course archived → Product `active=false`.

---

## 6. Webhook events (Stripe → `/api/stripe/webhook`)

**Shared routing approved by the project owner on 2026-12-23.** For all six event types below, `metadata.kind === "dessert"` selects the desserts handler before class metadata parsing. Other events retain the existing behavior below. Both handlers use one ledger and transaction. Stripe preparation reads precede the transaction. Recovery of an already issued refund can require a lookup during apply.

Dessert Checkout, PaymentIntent (copied by Stripe to the charge) and invoice metadata carry only kind, orderId and cartToken digest. Checkout reserves for 31 minutes plus five minutes of grace. Completion and delayed success verify the session, CAD and the sold total plus Stripe tax. A mismatch leaves the order unpaid and saves the PaymentIntent for dashboard refunds. Preparation expands the Stripe tax breakdown when needed. QST/TVQ amounts go to taxQst and the remaining tax goes to taxGst, including the entire tax when no split is available. Late payments take remaining capacity or receive a full refund keyed by PaymentIntent. On charge_already_refunded, the handler recovers the existing pending or successful refund by PaymentIntent. Expiry and delayed failure release pending orders only. Charge refunds match the payment reference and append new refund IDs, changing status only for full refunds. Invoice finalization records the receipt. Dessert email jobs are deferred.

W5-18 supersedes the email deferral. The first paid transition queues customer (FR/EN) and owner (Spanish to notifyEmail) send-email jobs in the settlement transaction. Window times follow showHours. If settings were cleared after closing, a missing recipient logs only the order ID. Late full-window refunds queue an oversell notice. A staff refund queues a cancellation notice on the first cancelled → refunded transition, including webhook recovery. Zero-total staff cancellations notify immediately.

Processing envelope (applies to every event):
1. Verify the signature with `STRIPE_WEBHOOK_SECRET` on the **raw** body.
2. Open a Payload transaction. `INSERT processed-stripe-events(eventId)`. On a unique violation → commit nothing, return `200 { outcome: 'skipped' }`.
3. Apply the handler in the same transaction. Emails are **enqueued as jobs** inside the transaction and sent after commit, so a rollback never sends an email.
4. Handler throws → rollback (the event row disappears too) → return `500` → Stripe retries.

| Event | Handler |
|-------|---------|
| `checkout.session.completed` (`payment_status = paid`) | **Before the transaction:** read the hold (metadata `holdId`) for `quantity` N + `attendees`; verify Stripe line quantity = N; upsert the buyer (`customer_details.email`) and each guest via `identity.upsertCustomerByEmail` (existing customer → linked, never overwritten). **In the transaction:** create Order `paid` (unique on session ID; `customer` = buyer, item `quantity` N). In-person: `SELECT … FOR UPDATE` on the session row; hold valid → convert hold → create **N** enrollments; hold expired and **≥ N** seats remain → create N enrollments anyway; hold expired and **fewer than N** seats → `refundOrder` of the **whole order** (no partial fulfilment) + `oversell-refund` email to the buyer, outcome `refunded`. Enrollments: index 0 = buyer, index i = `attendees[i−1]`'s customer, `attendeeName` set, `seatAmount` per §3.4. Per attendee customer: `access.grantEntitlement({ source: 'purchase', sourceRef: orderId })` (online: N = 1, buyer only). Enqueue `order-confirmation` to the buyer (`.ics` for the session) and one `enrollment-confirmation` (+ own `.ics`) per guest. No magic link in Wave 2 emails (portal login = W3-01). |
| `checkout.session.async_payment_succeeded` | Same as completed. |
| `checkout.session.async_payment_failed` | Release holds, order `cancelled`. |
| `checkout.session.expired` | Holds → `released`. `scheduling.onSeatReleased(session)`. |
| `charge.refunded` | Update `order.refunds` (dedupe by `stripeRefundId`; copy `metadata.enrollmentId` → `refunds[].enrollment`), set the status. Full refund → revoke the purchase entitlements of **every** attendee + all N enrollments `refunded` → `onSeatReleased` (once). Partial refund → `partially_refunded`; no access/enrollment change in Wave 2 (the W3 per-seat cancellation updates the one enrollment + entitlement itself before calling `refundOrder({ enrollmentId })`). `refund-issued` email to the buyer only. |
| `invoice.finalized` | Store `stripeInvoiceId` and `invoicePdfUrl` on the order (receipts). |

Internal jobs (Payload Jobs Queue, task slugs): `stripe-sync-course`, `stripe-sync-discount`, `send-email`. `waitlist-notify` and `issue-certificate` are **dropped** (CCR-W3-5/6): waitlist notices and certificate emails are enqueued directly as `send-email` jobs inside the caller's transaction, so Wave 3 adds no job slug (no jobs-enum migration).

---

## 7. DB ownership rules

- Only the owning module writes its collections — through Payload Local API or raw SQL for locks in `commerce` and `desserts`. Both use `src/lib/tx.ts`. Desserts also aggregates booked counts in SQL and serializes reservations by cart and by method, date and window key. Other modules call the owner's `index.ts`.
- Reading another module's collection via Payload Local API is allowed **only** in server components for display (read-only). Writes are never allowed.
- Exceptions (CCR-W2-4): commerce reads `sessions.capacity, status, course, starts_at` inside its locked raw-SQL `SELECT … FOR UPDATE` (F3) — all other catalog data via `@/modules/catalog`; commerce reads `customers` name/email/phone/dietaryNotes **read-only** to build attendee rows/CSV.
- Schema changes = a Payload migration generated by the owning module's agent (`pnpm payload migrate:create <module>-<change>`). Migrations are reviewed by the orchestrator (Opus) before merge.
- No `push: true` outside local dev.

---

## 8. Change log
| Date | Version | Change | By |
|------|---------|--------|----|
| 2026-10-07 | 1.0-draft | Initial contract from Wave 0 discovery | orchestrator |
| 2026-10-18 | 1.1 | CCR approved by Erick: (1) `auth-rate-limits` collection added to identity (§1, §3.2); (2) `customers.sessionVersion` for revocable sessions, logout revokes all devices (§3.2, §4, §5.1) | backend-engineer |
| 2026-10-19 | 1.2 | CCR-W2-1 approved by Erick: catalog adds `getSessionView`, `getCourseCommerceRecord`, `recordCourseStripeSync`; `getSessionWithAvailability` removed (no catalog → commerce import) (§4) | architect |
| 2026-10-19 | 1.2 | CCR-W2-2 approved by Erick: `identity.consumeRateLimit` on `auth-rate-limits`, no schema change; checkout 10/IP/h (§4, §5.1) | architect |
| 2026-10-19 | 1.2 | CCR-W2-3 approved by Erick: notifications `enqueueEmail`, `notificationsJobTasks`, `IcsInput`, `Attachment`, `EmailData` (§4) | architect |
| 2026-10-19 | 1.2 | CCR-W2-4 approved by Erick: `POST /api/checkout/release` + `releaseCartHolds`, `commerceJobTasks`, commerce owns `api/{sessions,orders}/**`, §7 read exceptions (locked sessions read, customers read-only for attendees) (§1, §4, §5.1, §7) | architect |
| 2026-10-19 | 1.2 | CCR-W2-5 approved by Erick: modules export `<module>JobTasks`, `payload.config.ts` composes `jobs.tasks` (§1) | architect |
| 2026-10-19 | 1.2 | CCR-W2-6 approved by Erick (D9 change, client-confirmed): multi-seat purchase. `site-settings.maxSeatsPerPurchase` default 4 (max 10); `seat-holds.attendees[]` + PII retention; `enrollments.seatAmount`; `orders.refunds[].enrollment`; `CartLine.attendees`, `AttendeeInput`, `AttendeeRow`; checkout validation rules; `refundOrder.enrollmentId`; `EmailData` `enrollment-confirmation` + `quantity`/`attendees`; webhook: guest customer upsert, N enrollments + per-attendee entitlements, whole-order refund on oversell; availability sums hold quantity (§3.1, §3.3, §3.4, §3.7, §4, §5.1, §6). Schema lands in one migration owned by W2-02b | architect |
| 2026-11-08 | 1.3 | **Pending Erick approval** — Wave 3 plan. CCR-W3-1 catalog seams (`listCoursesByIds`, `getCourseLessonsContent`, `getLessonVideoRef`, `recordLessonVideo`, `getMaterialDownload`, `listSessionsStartingBetween`; `lessons.video.{uploadId,status}`, provider `fake`). CCR-W3-2 identity `updateCustomerProfile`, localized magic-link URL. CCR-W3-3 notifications `EmailData` for 5 W3 templates + `accountUrl`. CCR-W3-4 commerce seats (`executeSeatCancellation`, `issueCreditCode` impl, `getEnrollmentView`, `listCustomerEnrollments`, `listCustomerOrders`, `setEnrollmentAttendance`, `AttendeeRow.locale`, buyer read of guest seats). CCR-W3-5 scheduling (`reminder-deliveries`, `cancelEnrollment.actorId`, `previewCancellation`, attendance route, `waitlist-notify` slug dropped). CCR-W3-6 learning (`/api/materials/:id` moved from catalog, player/progress/certificate/comment views, `issue-certificate` slug dropped). CCR-W3-7 video (provider interface + `fake`, `verifyWebhook`, webhook/upload routes, preview rule). CCR-W3-8 platform (DEP-W3 pins `@mux/mux-node@15.5.0`, `@mux/mux-player-react@3.14.1`, `@react-pdf/renderer@4.9.0`, `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` at lockfile-resolved versions; `lib/r2.ts`; env `VIDEO_FAKE_ALLOWED`, `SEO_INDEXABLE_HOSTS`). One migration `w3_schema` owned by W3-07 (§1, §3.1, §3.5, §3.7, §4, §5.1, §6) | architect |
| 2026-11-16 | 1.4 | **Pending orchestrator review** — W4-07 (additive only). scheduling: `schedulingJobTasks` (job `session-cancel`, queued by the catalog `sessions` afterChange hook by slug when a staff user saves status `cancelled`), `cancelSessionSeats({ sessionId, actorId })` (every seat: full refund of `getSeatCancellationCap` via `executeSeatCancellation`, sequential, resumable), `previewStaffCancellation({ enrollmentId })` → `{ allowed, reason?, policy, full, retry }`, `cancelEnrollment.mode?: 'policy' \| 'full'` (full = staff only). §5.1 `GET /api/enrollments/:id/cancel` (staff preview) and `POST` body `{ mode? }`. notifications `cancellation-confirmation` data `reason?: 'session-cancelled'`. Admin-only virtual fields `courses.priceDollars`, `discount-codes.{percentValue,amountDollars}` (no column). Migration `20261116_022748_w4_07_session_cancel_job` (jobs task_slug enums) | backend-engineer |
| 2026-11-17 | 1.4 | **Pending orchestrator review** — W4-08 (additive only). notifications `EmailData['waitlist-seat-available']` gains optional `removeUrl` (signed remove link). scheduling: `POST /api/waitlist/remove {token}` (Origin check, 10/IP/h, idempotent), page `/waitlist/remove` (fr `/liste-attente/retrait`), exports `removeWaitlistEntryByToken`, `signWaitlistRemoveToken`, `verifyWaitlistRemoveToken`. No schema change. | backend-engineer |
| 2026-12-23 | 1.5 | W5-10 adds quotes collections, settings, submission route and notification job, two email templates and optional replyTo (§1, §3, §4, §5.1). | backend-engineer |
| 2026-12-23 | 1.5 | W5-10 adds the localized cake form view, field errors and Spanish event display (§4, §5.1). | backend-engineer |
| 2026-12-28 | 1.5 | W5-23 adds `site-settings.chargeTaxes` (§3.1) and checks Stripe Tax readiness before enabling collection. | backend |
| 2026-12-31 | 1.5 | W6-07a: `/account/sessions` redirects to `/account`, which now lists the upcoming classes (§5.2). Approved by Erick. | frontend |

# DESIGN SPEC — Cook for Friends Platform

Status: **PROVISIONAL BRAND** (W4-24, sampled from the client logo files received 2026-12-10; client still has to confirm hex values and fonts). Every visual value lives in one file: `apps/web/src/styles/tokens.css`. Swapping the brand = editing that file (plus font imports in `src/app/(frontend)/[locale]/layout.tsx`). No component may hard-code a color, font, radius, shadow or duration.

---

## 1. Token architecture

Two layers:
1. **Brand primitives** (`--brand-*`): raw values. The only layer the brand swap touches.
2. **Semantic tokens** (`--color-*`, `--font-*`, `--radius-*` …): what components use. They map to primitives.

Tailwind v4 reads semantic tokens through `@theme inline` in `globals.css`, so utilities like `bg-surface`, `text-fg-muted` and `rounded-card` resolve to CSS variables. shadcn/ui variables (`--background`, `--primary`, …) are aliased to the same semantic tokens.

`tokens.css` is the source of truth; this table only explains the choices.

| Primitive | Value | Use | Contrast note |
|-----------|-------|-----|---------------|
| `--brand-purple` | `#73408d` | Primary actions, active states, links | White text OK (7.4:1) |
| `--brand-gold` | `#e4a84a` | Ring motif, secondary fill | **Never behind white text** |
| `--brand-blue` | `#65aae0` | Info fill | **Never behind white text** |
| `--brand-sky` | `#7cc0e7` | Ring motif | Decorative only |
| `--brand-lilac` | `#c78ee4` | "Cake Party" sub-brand, unused so far | Decorative only |
| `--brand-ink` / `--brand-muted` | `#251a2c` / `#655b6b` | Text | AA on paper and on `surface-muted` |
| `--brand-paper` / `--brand-surface-2` | `#fdfdfd` / `#f5f4f6` | Page / bands and fills | Near-neutral on purpose: purple stays an accent |

**Swapping a color.** The client's own list says purple `#9d24b2` and blue `#4dc1ea`. Change that one primitive: light and dark shades are `color-mix()` derivations. Shadows use the text ink, not the accent. Three places cannot read CSS variables and need the same edit: `src/app/manifest.ts`, `src/modules/learning/pdf/certificate-document.tsx`, and the email templates.

**Fonts.** Display: **Fredoka** 500 (rounded terminals and near-circular bowls, the closest open match to the logo lettering). Body: **Nunito** (rounded but readable at length, full French accents). Both self-hosted, two families max. Provisional until the client confirms.

**Signature motif.** `BrandRings`: the sky / gold / purple rings of the round badge. Used only on the certificate, empty states and courses without a photo. Do not add it elsewhere.

**Radius has meaning.** `control` (10px) = things you press or type in. `card` (16px) = photos, video, the certificate tray. `sheet` (3px) = printed paper. Lists and tables have no radius: they are rows separated by rules.

**Sticky offset.** `--header-height` is the single source for the header, `--sticky-top` and `scroll-padding-top`. Never hard-code a `top` on a sticky column. The header is opaque.

Dark mode: **not in MVP.** The tokens are structured so a `[data-theme="dark"]` block can be added later without component changes.

## 2. Layout rules
- Mobile-first. Breakpoints: Tailwind defaults (`sm 640`, `md 768`, `lg 1024`, `xl 1280`). Test at 320, 375, 768, 1024, 1440.
- Container: `max-width: var(--container-max)`, side gutter ≥ 16px at every width.
- Section rhythm: `padding-block: var(--space-section)`. Alternate `--color-bg` and `--color-surface-muted` bands. Spacing is deliberately not uniform: the hero and editorial sections get more air than lists do.
- Course imagery is the hero of the product: food photography at full bleed or in large aspect-ratio frames (`4/5` cards, `16/9` hero). Always use `next/image` with explicit `sizes`. Only the hero image gets `priority`.

## 3. Components (shadcn/ui base, restyled through tokens)

| Component | Where | Variants / rules |
|-----------|-------|------------------|
| `Button` | everywhere | `primary` (accent fill), `secondary` (outline), `ghost`, `link`. Sizes `sm`, `md`, `lg`. Visible focus ring `2px var(--color-focus)` with offset 2px. Loading state keeps the button's width |
| `CourseCard` | catalog, home | Image 4/5, format badge (`En personne` / `En ligne`), title (display font), level, duration, price (`45,00 $` in FR, `$45.00` in EN, via `Intl.NumberFormat(locale, { currency: 'CAD' })`), next session date for in-person |
| `SeatBadge` | session picker | `ok` / `low` ("Plus que 2 places") / `full` → switches the CTA to "Liste d'attente" |
| `SessionPicker` | course detail | List grouped by month. Each row: date (localized long format, America/Toronto), time range, location name, seats badge, select radio. Keyboard navigable (radio group semantics) |
| `CartDrawer` / cart page | storefront | Line items, hold countdown (mm:ss) once checkout starts, promo codes entered on Stripe Checkout (not in our UI) |
| `LocaleSwitcher` | header | `FR · EN` text toggle. Keeps the current path via next-intl `usePathname` + `Link locale` |
| `LessonList` | player | Ordered steps on one line. Same row shape for all; marker = number or check; current row = `primary-light` fill + `aria-current="page"`. No preview badge for owners |
| `VideoPlayer` | player | Wraps the provider player. Fetches a playback URL on mount and refreshes before `expiresAt`. Shows a poster plus a localized error state on 403. Never mounted for a lesson without a video |
| `CertificateCard` | lesson, course, history | `CertificateSheet` (small render of the PDF, same composition: change both together), course, date, code in mono, download |
| `EmptyState` | portal | Brand rings + localized message + one primary action |
| `AccountNav` | portal | Dashboard, then "Learning" and "Account" groups, sign out under a rule. Active = fill + bold + filled icon. One scrollable row below `lg` |
| `LessonStage` | player | Video only when one exists. Text lessons open with the text at `--text-lg`. Done = green status, next lesson = primary button |
| `Toast` | global | shadcn `sonner`. Messages always come from i18n keys |
| `FormField` | forms | Label above the input, help text, error text in `--color-danger` with `aria-describedby` |

Page builder blocks (`hero`, `gallery`, `testimonials`, `cta`, `richText`) render in `src/components/storefront/blocks/*`. One component per block. Props = the Payload block type.

## 4. States and interaction
- Every interactive element has designed hover, focus-visible and active states. Hover lifts cards with `translateY(-2px)` + `--shadow-raised`. Motion uses only `transform` and `opacity`.
- Loading: skeletons matching the final layout on lists. Spinners only inside buttons.
- Errors: inline for forms. Full-page localized `error.tsx` for each segment. Messages come from `errors.<code>` keys (CONTRACT §2).
- Sold out: never hide a session. Show it as full with a waitlist CTA.

## 5. Accessibility
- WCAG 2.2 AA. Text contrast ≥ 4.5:1 against `--color-bg` and `--color-surface`. **Any brand swap must re-verify contrast.**
- Semantic landmarks (`header`, `nav`, `main`, `footer`). One `h1` per page. `lang` attribute on `<html>` = current locale.
- Focus is managed on route change in the portal player (move focus to the lesson title).
- Video captions: the player shows captions when the provider has them. Recommend that the client upload FR captions.

## 6. Email and PDF
- React Email templates use a reduced token set inlined at build time (bg, fg, accent, font fallbacks: Georgia / Arial). Max width 600px. FR and EN, chosen by recipient locale.
- Certificate PDF (`@react-pdf/renderer`): A4 landscape, display font for the name, course title, date (localized), verification code + verify URL, brand logo and rings. Built-in Helvetica (no runtime font fetch).

## 7. Do NOT
- Hard-code hex, rgb or oklch values outside `tokens.css` (exceptions: the three files listed in §1).
- Use default shadcn styling unmodified as a finished design.
- Use uniform spacing everywhere or gradient-blob heroes.
- Put any customer-facing string in components without i18n.
- Animate layout properties (width, height, top, left, margin, padding).
- Add a third font family.

# W4-20 — Admin polish pass + EN/ES admin UI

**Status:** in-review
**Wave:** 4
**Agent:** frontend-architect
**Branch:** w4-20-admin-polish

## Scope

### A. Full Payload admin theme polish (custom.scss)
- Nav sidebar: 8-12px gutters, group headings, active purple pill, hover states, logo size
- Dashboard collection cards: Hub-style light branded cards (gradient top bar, hover lift)
- List views: table headers, row hover, pagination, empty states
- Edit views: tabs, field sections, save/publish buttons, status pills, sidebar
- Buttons, inputs, selects, date pickers, upload
- Modals, toasts, login page
- Breadcrumb/header bar
- Locale + language selectors
- Dark theme toggle hidden (light only)

### B. Dashboard responsive fixes
- `.cff-main-grid` stacks at ≤768px
- `.cff-kpi-grid` responsive (auto-fit minmax)

### C. Admin UI language EN + ES (ES default)
- `payload.config.ts` i18n: `supportedLanguages { en, es }`, `fallbackLanguage "es"`, removed `fr`
- All collection labels: `{ fr, en, es }` (backward compat keeps fr key; admin reads es/en)
- All admin.group labels: `{ fr, en, es }`
- OwnerDashboard: `t(es, en)` for all strings, ES default
- CancelSeatControl: `Type Lang = "es" | "en"`, full ES strings
- SessionAttendees: `Type Lang = "es" | "en"`, full ES column headers
- AttendanceControl: ES labels
- LessonVideoField: ES strings, fallback "es"
- MoneyCell: `"es-419"` default locale (CAD in Latin American Spanish)
- Logo: "Panel de gestión" subtitle added, logo 48×48 (was 36×36)
- Content localization locales (fr, en) unchanged

### D. E2E screenshots
- `e2e/w4-20-admin-polish.test.ts`: login as staff, screenshots at 1440+390
  - Login page, Dashboard ES, Dashboard EN, Nav open 390
  - Courses list, Course edit, Sessions list, Session edit
- CI artifact: `w4-20-screenshots` (14-day retention)

## Files changed
- `src/app/(payload)/custom.scss` — full rewrite (polish pass)
- `src/admin/Logo.tsx` — bigger logo + subtitle
- `src/admin/views/OwnerDashboard.tsx` — ES/EN, responsive CSS, SVG icons
- `src/admin/CancelSeat/index.tsx` — lang fallback es
- `src/admin/CancelSeat/CancelSeatControl.tsx` — Type Lang es|en, ES strings
- `src/admin/SessionAttendees/index.tsx` — Type Lang es|en, ES strings
- `src/admin/SessionAttendees/AttendanceControl.tsx` — Type Lang es|en, ES strings
- `src/modules/video/admin/LessonVideoField.tsx` — Type Lang es|en, ES strings
- `src/modules/catalog/admin/MoneyCell.tsx` — es-419 default locale
- `src/payload.config.ts` — i18n supportedLanguages {es,en}, fallbackLanguage es
- `src/modules/catalog/fields/labels.ts` — es keys on group labels
- `src/modules/commerce/labels.ts` — es key
- `src/modules/learning/labels.ts` — es key
- Multiple collection files — es key on all label objects
- `e2e/w4-20-admin-polish.test.ts` — new E2E screenshot tests
- `.github/workflows/ci.yml` — w4-20-screenshots artifact step

## Done criteria
- [ ] CI passes green
- [ ] w4-20-screenshots artifact downloaded and visually approved
- [ ] ES strings display in sidebar, collection cards, dashboard
- [ ] EN switch via ?lng=en works
- [ ] Mobile 390 cards stack
- [ ] Logo visible and larger

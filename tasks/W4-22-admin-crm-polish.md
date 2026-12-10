# W4-22 — Admin CRM-grade polish (polish wave 1)

**Status:** complete — E2E fixes pushed (contrast + edit-page navigation), awaiting CI green
**PR:** https://github.com/bnzo-labs/cook-for-friends/pull/58
**Wave:** 4 (polish)
**Agent:** frontend-architect
**Branch:** w4-22-admin-crm-polish · worktree `/Users/erick/work/cff-w4-22`
**Approved by Erick:** 2026-12-05 (items 1–11 below)

## Why
Erick: admin "looks like half-done AI slop". Dashboard is OK; everything past it is stock Payload with a purple tint.
Target: feel like a real CRM, sibling of the owner Hub (`/Users/erick/work/cff-hub`, refs in
`/Users/erick/brain/projects/Cook For Friends/platform/assets/brand-ref/` — `hub-pedidos-muffi.png` is the north star:
persistent icon sidebar, big page title + count + one primary CTA, filter pills, clean tables, Muffi mascot).
Current state screenshots: `/Users/erick/brain/projects/Cook For Friends/platform/assets/admin-w4-20/`.

## Hard rules
- UI layer only. No changes to commerce/seat/refund/portal logic, data models, migrations, or CONTRACT.md interfaces.
  Admin config (field `admin.*` options, labels, `useAsTitle` via existing/virtual field without schema migration, custom
  cells/components, tabs/rows/collapsibles that do NOT change stored data shape) is allowed.
  - Payload `tabs` WITHOUT `name` = presentational only (no data shape change). Never use named tabs/groups that would nest data.
  - If a change would need a migration → stop, note it in SESSION, skip it.
- Nav items + order stay the same (visual execution only).
- Scoped BEM selectors + Payload CSS vars (lesson from W4-20: global selectors broke cards/selects).
- Colors only from tokens. Motion 100/150/200/300ms, nothing > 400ms, respect prefers-reduced-motion.
- Regenerate `importMap.js` after adding components (CI guard exists — W4-18).
- No full local `next build`; use targeted tsc/tests + CI.
- Admin UI languages ES (default) + EN. Every new string via existing `t(es,en)` pattern.

## Scope (approved queue)
1. **Remove stock collection-card grid** under OwnerDashboard (Catálogo/Contenido/… boxes). Dashboard = custom view only.
2. **Labels**: every field label/description ES + EN, plain wording (e.g. "Precio" not "PRICE IN DOLLARS (TAX-EXCLUSIVE)", "URL" not "SLUG"). Column headers in lists too.
3. **Hide Stripe internals** on courses (stripe product/price id, sync error) → one read-only sync badge (Sincronizado ✓ / Pendiente / Error + tooltip with error). Fields stay in schema; hide via `admin.hidden`/custom UI field.
4. **Persistent sidebar ≥1024px** Hub-style: icon per collection, active pill, group headings, logo top, logout bottom. Hamburger stays <1024.
5. **List views** (Courses, Sessions, Orders at minimum; apply cells broadly):
   - status pill cells (published/draft, scheduled/cancelled, paid/refunded…), money cell `$50.00`, course thumbnail, session seats `3/6` mini bar, dates formatted es/en.
   - Hub-style list header: big title, "N en total", primary "+ Nuevo …" button.
   - Status filter pills above table (Payload `where` query param links — no new endpoints).
6. **Course edit in tabs** (unnamed tabs): Contenido · Precio y formato · Medios · Lecciones y materiales · SEO. Help text under fields.
7. **Session edit**:
   - human title "Macarons · mar 9 dic, 14:00" (custom document title component / virtual field without migration),
   - location fields in a compact row/collapsible card,
   - participants table: initials avatar, name+email stacked (no duplicate buyer email), present/absent segmented toggle (replace native select — same API), cancel seat moved into ⋯ row menu (same CancelSeatControl logic/confirm dialog).
8. **Empty states with Muffi**: copy Muffi asset from `/Users/erick/work/cff-hub/public/` (hello.gif / sleeping.gif — check which reads best; prefer a static frame/PNG or optimized webp, ≤40KB) into `public/admin/`. Every empty list + dashboard "nothing to act on" state: Muffi + warm ES/EN copy.
9. **Motion/feel**: row + button hover/press, focus-visible rings, styled save/publish toasts, skeleton for dashboard widgets, 150–200ms transitions.
10. **Dashboard tightening**: KPI cards show delta vs previous period (computed in existing dashboard data fetch — read-only queries), upcoming sessions as compact rows (one line each, seats pill), not tall progress-bar stacks.
11. **Foundation**: 8pt spacing, one heading scale (Fredoka headings / existing body font — no new families), consistent icon stroke, 390px mobile pass for all of the above.

## Not in scope
Sessions calendar view, customer profile page (flagged, not approved), storefront, portal.

## Verification
- Extend/replace `e2e/w4-20-admin-polish.test.ts` → `e2e/w4-22-admin-polish.test.ts`: screenshots 1440 + 390, ES + EN (Accept-Language), for: login, dashboard, courses list, course edit (each tab), sessions list, session edit (with participants), orders list, one empty list. CI artifact `w4-22-screenshots`.
- Existing admin E2E (save/publish, cancel seat, attendance, CSV) must stay green.
- Self-review every screenshot against items 1–11 with a per-shot checklist in SESSION before claiming done. Orchestrator will review the artifact independently.

## Done criteria
- [ ] CI green
- [ ] Screenshot artifact passes orchestrator review
- [ ] No hardcoded colors outside token block
- [ ] SESSION.md + this file updated; POLISH_REPORT.md at repo `docs/POLISH_REPORT.md` (before/after change log)

### E2E fix round (2026-12-10)
- CI run 47527198770: 3 E2E failures, everything else green.
- `w3-05-attendance` axe color-contrast: attendee email, "booked by" label and row menu `···` used `--theme-elevation-500`, not overridden in the CFF theme → Payload default `#808080` = 3.74:1 on cream `#faf8fc`. Now `var(--cff-muted)` (`#7a6585`): 4.94:1 on cream, 4.71:1 on hover surface `#f8f1fc`, 5.21:1 on white. Kept muted (not ink) so the name/email hierarchy survives.
- `w4-22` course edit + session edit 1440: test clicked the row centre. Payload list rows are not clickable; only the first-column cell link navigates, so no navigation → `waitForURL` 15s timeout. Tests now read the `td a` href and `goto` it (same pattern as passing w4-20 spec).
- Local E2E not run: no `.env` in worktree (CI-seeded DB/creds only). tsc + eslint on changed files exit 0 (local binaries; global pnpm crashes on Node 20).

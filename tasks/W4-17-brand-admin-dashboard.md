---
type: task
id: W4-17
status: in-progress
wave: 4
module: ui, storefront, admin-ext
agent: frontend-architect
model: sonnet
depends-on: [W4-12]
---

# W4-17 — CFF Brand Application + Owner Dashboard

## Mission
Apply Cook for Friends brand (purple/amber/blue, Fredoka + Nunito) to storefront and Payload admin.
Rebuild admin home as an owner dashboard (Carolina-first UX). Admin must feel like a sibling of the Hub she already uses.

## Context loading (in order)
1. `CLAUDE.md`
2. `docs/SESSION.md`
3. This file
4. `docs/CONTRACT.md` §1 (ui, storefront, admin-ext rows), §3
5. `docs/DESIGN_SPEC.md` §1–§3
6. Brand refs: `/Users/erick/brain/projects/Cook For Friends/platform/assets/brand-ref/`
7. `apps/web/src/styles/tokens.css` (current tokens — replace brand primitives only)
8. `apps/web/src/styles/fonts.ts` (swap fonts)
9. `apps/web/src/app/(payload)/custom.scss` (admin theme)
10. `apps/web/src/payload.config.ts` (admin logo/icon/views/groups)

## Scope

### A. Tokens + Fonts
- Replace brand primitives in `tokens.css` with CFF palette (purple, amber, blue)
- Swap fonts: Fraunces→Fredoka, Inter→Nunito (self-hosted woff2, latin+latin-ext)
- Semantic tokens, Tailwind mappings, shadcn aliases: unchanged names

### B. Payload Admin Theme
- `custom.scss`: override Payload `--theme-*` vars with CFF purple + lilac surfaces
- Logo.tsx + Icon.tsx components (use logo-cff-lineal.png)
- Admin sidebar groups in plain FR: Catalogue, Ventes, Contenu, Réglages
- Hide technical collections (magic-link-tokens, auth-rate-limits, seat-holds, processed-stripe-events, reminder-deliveries, lesson-progress) from non-admin roles

### C. Owner Dashboard (admin home)
- `beforeDashboard` server component: OwnerDashboard
- Shows: upcoming sessions (7d) with fill bars + flags, weekly/monthly revenue, 5 latest orders, needs-attention section
- Quick actions: 6 big tiles (Nouveau cours, Ajouter une séance, Voir les inscrits, Annuler une séance, Codes promo, Paramètres)
- Loading skeletons, empty states (staging has few orders)

### D. Storefront Brand
- Apply CFF tokens to: CourseCard, buttons, header/footer, session pills, booking flow, cart, auth pages
- Visual layer only — no logic changes

### E. Tests
- Unit tests: dashboard revenue math, fill-rate calc, needs-attention query logic
- E2E smoke: admin dashboard renders for staff, denied for customer

## Acceptance criteria
- [ ] `pnpm tsc --noEmit` passes
- [ ] `pnpm lint` passes  
- [ ] CI green (typecheck + test + lint)
- [ ] Fredoka + Nunito self-hosted, no Google Fonts network request at runtime
- [ ] All brand colors reference CSS tokens — zero hardcoded hex in components
- [ ] Admin custom.scss applies CFF purple primary, lilac surfaces, rounded inputs
- [ ] Payload admin shows CFF Logo + Icon
- [ ] Admin home renders OwnerDashboard for staff, redirects/blocks for customers
- [ ] Dashboard shows: upcoming sessions, revenue KPIs, latest orders, needs-attention, quick actions
- [ ] Empty states + loading skeletons on all dashboard sections
- [ ] Storefront CourseCard, buttons, header use CFF brand colors
- [ ] No new migrations generated
- [ ] No csrf/auth code touched
- [ ] Screenshot at 1440 + 390 showing admin dashboard + storefront home

## Files to create / edit
- Edit: `apps/web/src/styles/tokens.css` (brand primitives + new semantic tokens)
- Edit: `apps/web/src/styles/fonts.ts` (Fredoka + Nunito)
- Create: `apps/web/src/styles/fonts-files/fredoka-latin-var.woff2`
- Create: `apps/web/src/styles/fonts-files/nunito-latin-var.woff2`
- Edit: `apps/web/src/app/(payload)/custom.scss`
- Create: `apps/web/src/admin/Logo.tsx`
- Create: `apps/web/src/admin/Icon.tsx`
- Edit: `apps/web/src/payload.config.ts` (admin.components, admin.groups, collection admin.hidden)
- Create: `apps/web/src/admin/views/OwnerDashboard.tsx`
- Create: `apps/web/src/admin/views/dashboard-data.ts`
- Create: `apps/web/src/admin/views/__tests__/dashboard-data.test.ts`
- Edit: storefront components (CourseCard, FallbackHomePage, layout header/footer, booking, cart)
- Edit: `apps/web/public/brand/logo-cff-lineal.png` (copy)
- Edit: `docs/SESSION.md` (append entry)

## DO NOT TOUCH
- `src/migrations/**`
- `src/payload-types.ts`
- `src/payload.config.ts` csrf block
- `src/modules/*/collections/**` (data model)
- `src/app/(frontend)/[locale]/(site)/**` commerce logic (booking, cart, checkout)

## Erick handoffs
- None blocking. After PR: review screenshots, confirm FR copy in dashboard labels.

## Done when
Status set to `complete`, all acceptance criteria ticked, SESSION.md updated.

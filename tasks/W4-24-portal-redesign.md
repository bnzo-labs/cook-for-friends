# W4-24 — Student portal redesign (account area + lesson player)

**Status:** in review, CI green on `802a619`
**PR:** https://github.com/bnzo-labs/cook-for-friends/pull/60
**Wave:** 4 (polish)
**Agent:** ui-designer + frontend-architect
**Branch:** w4-24-portal-redesign

## Why
Founder smoke test 2026-12-11: every flow works, the look is generic. UI layer only: no change to behavior, routes or data.

## Acceptance criteria
- [x] 1. Header shows the real logo alone (site-wide, footer too)
- [x] 2. Header opaque; sticky columns and anchors stop below it
- [x] 3. Lesson without a video leads with its text, no placeholder box
- [x] 4. Hierarchy: rows and rules instead of identical cards; radius has meaning
- [x] 5. Account menu: icons, groups, active state, sign out apart
- [x] 6. Lesson list: uniform rows, no "Preview" chip
- [x] 7. "Completed" is a clear status; "Next lesson" is the primary button
- [x] 8. Certificate: rendered preview, code, download; PDF restyled to match
- [x] Logo-sampled colors in `tokens.css`, one-line swap; fonts documented in DESIGN_SPEC
- [x] FR + EN
- [x] CI green (unit, integration, E2E, axe, Lighthouse)
- [ ] Founder review

## Notes
- `e2e/w4-24-portal-redesign.test.ts` pins the eight fixes. Screenshots: `W424_SCREENSHOTS=1`.
- Accessibility fixes in the shared header/footer: language switcher labels (WCAG 2.5.3), distinct name for the footer one.
- Lighthouse LCP warnings (> 2.5 s, warn level) on 6 storefront pages are the same on `main`.
- Out of scope: admin theme and email templates keep their own inline colors.

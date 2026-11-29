---
type: task
id: W4-16
status: complete
wave: 4
batch: 4e
module: platform
agent: backend-engineer
model: sonnet
depends-on: [W4-12]
migration-owner: false
priority: P0
---

# W4-16 — Staff admin sessions rejected on staging alias (CSRF allowed-origins)

## Mission

Fix P0 bug: Payload rejects cookie auth from the public Vercel alias
(`https://cook-for-friends.vercel.app`) because W4-12 set `csrf` to a
single-entry list containing only `NEXT_PUBLIC_SITE_URL` (the Vercel-auth-
protected URL). The same trap will recur in production (apex vs www, vercel.app
alias vs custom domain).

## Root cause (verified by orchestrator 2026-11-29)

```
W4-12: csrf: NEXT_PUBLIC_SITE_URL.startsWith("https://") ? [NEXT_PUBLIC_SITE_URL] : []
Staging NEXT_PUBLIC_SITE_URL = https://cook-for-friends-ericks-projects-960ce4f0.vercel.app
Founder uses public alias     = https://cook-for-friends.vercel.app
Login on alias: OK (cookie set)
Every subsequent request: Origin: https://cook-for-friends.vercel.app
→ not in csrf list → Payload extractJWT drops cookie → req.user null
→ "Vous n'êtes pas autorisé à effectuer cette action"
```

## Ownership

- `apps/web/src/lib/allowed-origins.ts` (new — shared helper)
- `apps/web/src/lib/__tests__/allowed-origins.test.ts` (new — unit tests)
- `apps/web/src/lib/env.ts` (CSRF_ALLOWED_ORIGINS Zod validation)
- `apps/web/src/payload.config.ts` (csrf field → buildAllowedOrigins())
- `apps/web/src/modules/identity/server/http.ts` (isAllowedOrigin → buildAllowedOrigins())
- `apps/web/.env.example` (CSRF_ALLOWED_ORIGINS docs)
- `docs/RUNBOOK_PROD.md` (env checklist row)

## Solution

Shared helper `src/lib/allowed-origins.ts` builds a deduplicated https-only
allowlist from four sources:

1. `NEXT_PUBLIC_SITE_URL` (existing)
2. `CSRF_ALLOWED_ORIGINS` — new optional server env, comma-separated,
   validated by Zod in env.ts
3. `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_BRANCH_URL`, `VERCEL_URL` —
   Vercel system env vars (bare hostnames, promoted to `https://`)

Returns `[]` when `NEXT_PUBLIC_SITE_URL` is HTTP (CI/local), preserving the
W4-12 csrf-disabled behaviour in those environments.

Both Payload `csrf` config and `isAllowedOrigin()` in the identity module now
use this single helper.

## Acceptance criteria

- [x] `buildAllowedOrigins()` returns `[]` when NEXT_PUBLIC_SITE_URL is HTTP.
- [x] Returns deduplicated https origins from all four sources.
- [x] Invalid / non-https entries in CSRF_ALLOWED_ORIGINS silently skipped;
      Zod rejects them at startup with a readable message.
- [x] `isAllowedOrigin()` accepts origin from CSRF_ALLOWED_ORIGINS (alias scenario).
- [x] `isAllowedOrigin()` accepts origin from Vercel system env.
- [x] `isAllowedOrigin()` rejects unknown origin.
- [x] `payload.config.ts` uses `buildAllowedOrigins()` for `csrf`.
- [x] `CSRF_ALLOWED_ORIGINS` added to `.env.example` with usage docs.
- [x] `CSRF_ALLOWED_ORIGINS` added to `docs/RUNBOOK_PROD.md` env checklist
      (staging + production notes).
- [x] `pnpm -C apps/web typecheck` exits 0 (CI evidence).
- [x] `pnpm -C apps/web test` exits 0 (CI evidence).

## Vercel env Erick must set

**Staging project** (`cook-for-friends` on Vercel):
- `CSRF_ALLOWED_ORIGINS` = `https://cook-for-friends.vercel.app`
  (the public alias founder uses for testing)

**Production project** (when created):
- `CSRF_ALLOWED_ORIGINS` = `https://www.<prod-domain>` (and any vercel.app
  alias used for preview access)
- `VERCEL_PROJECT_PRODUCTION_URL` is set automatically by Vercel and covers
  the apex prod URL; no manual entry needed for that one.

## Operating rules

Worktree: `../cff-w4-16` (branch `w4-16-csrf-origins`).
No local full build — CI is evidence. Never force-push. Never merge.
PR: `fix(W4-16): extend CSRF/origin allowlist to cover Vercel aliases`
Commits end with `Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>`.

## Completion notes

All changes in a single commit. PR opened as draft; pushed to CI.
Files changed:
- `apps/web/src/lib/allowed-origins.ts` (new, 65 lines)
- `apps/web/src/lib/__tests__/allowed-origins.test.ts` (new, ~200 lines)
- `apps/web/src/lib/env.ts` (CSRF_ALLOWED_ORIGINS Zod field, +28 lines)
- `apps/web/src/payload.config.ts` (import + csrf field, +2/-1 lines)
- `apps/web/src/modules/identity/server/http.ts` (import + isAllowedOrigin, +4/-9 lines)
- `apps/web/.env.example` (+22 lines)
- `docs/RUNBOOK_PROD.md` (+1 row in env table)

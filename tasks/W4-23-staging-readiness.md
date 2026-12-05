# W4-23 — Staging readiness for founder testing (portal + checkout)

**Status:** blocked-on-erick
**Wave:** 4
**Agent:** devops-agent
**Branch:** w4-23-staging-readiness · worktree `/Users/erick/work/cff-w4-23`
**Approved by Erick:** 2026-12-05 (env fixes + staging test-data cleanup)

## Why
Erick could not test the student portal on staging. Found 2026-12-05 via `vercel env ls`:
- `STRIPE_WEBHOOK_SECRET` absent (preview + production) → payments succeed but no order/enrollment/entitlement → portal empty.
- `VIDEO_FAKE_ALLOWED` absent → lesson placeholder video won't play (`VIDEO_PROVIDER` is set; verify its value is `fake`).
- Resend domain not verified (D8) → magic links likely only deliverable to the Resend account owner address.
- Cron worker (`infra/cron-worker`) maybe never deployed (Erick wrangler step).
Also staging DB is cluttered with `[E2E] …` / `Test online` / `Test in_person` records that make the admin look broken.

## Scope
1. Identify which Vercel env + Neon branch serves staging (`cook-for-friends.vercel.app`). Document in SESSION.
2. Stripe **test mode** only: create (or find existing) webhook endpoint `https://cook-for-friends.vercel.app/api/stripe/webhook` with the events the handler needs (see webhook module / W2-07 brief). Set `STRIPE_WEBHOOK_SECRET` on the staging Vercel env. Never touch live keys.
3. Set `VIDEO_FAKE_ALLOWED=true` (and confirm `VIDEO_PROVIDER=fake`) on staging env. Redeploy staging.
4. Check Resend: is the sending domain verified? If not, record exactly which recipient(s) can receive and put that in the checklist. Do not buy/verify domains.
5. Check cron: is the Cloudflare worker deployed and hitting `/api/cron/jobs`? (read-only check: worker list / recent job runs in DB). If not deployed and it needs Erick's `wrangler login`, write exact commands for him. Do not create Cloudflare accounts.
6. **DEFERRED** — Staging data cleanup deferred per Erick instruction 2026-12-05.
7. Smoke test after: one test-mode purchase of an online course with a deliverable email → order row exists → magic-link login → `/fr/compte` shows the course → lesson plays placeholder. Then delete that smoke purchase or leave it clearly named "Smoke".
8. Update `/Users/erick/brain/outputs/2026-11-22-cff-staging-test-checklist.md` section 0 with real state (ticked/what remains for Erick, exact inbox to use for magic links).

## Hard rules
- Test mode Stripe only. No prod deploy (W4-06 = Erick gate). No live keys.
- Backup before any delete. Never touch the dev DB or CI branches.
- If any step needs Erick's credentials/login → stop that step, write exact instructions, continue others.
- No secrets in git, logs, or SESSION.

## Findings (2026-12-05)

### Step 1 — Environment inventory
- **Staging URL**: `cook-for-friends.vercel.app` = **Vercel Production environment** (not Preview).
  `vercel project ls` confirms this is the "Latest Production URL".
  Preview deployments are behind Vercel Deployment Protection (HTTP 302 without bypass).
- **Neon branch**: `staging` branch (br-withered-flower-b5svs79e) — ready, serves the staging DB.
  Endpoint in `.env.staging`: `ep-winter-base-b5kb5sg4-pooler.c-7.us-east-2.aws.neon.tech`.
  Other branches: `production` (default, for W4-06 prod launch), `dev` (archived).
- **Vercel Production env**: has `DATABASE_URL` as Hidden Secret pointing to Neon `staging` branch.
  `.env.staging` file = local reference for running against staging DB; CRON_SECRET there does NOT
  match the Vercel Production CRON_SECRET (cron endpoint returned 401 with `.env.staging` secret).

### Step 2 — Stripe webhook (test mode)
- **Webhook created** (test mode ✓): `we_1UjICTQfLAgqrK3KDZXohyj1`
  URL: `https://cook-for-friends.vercel.app/api/stripe/webhook`
  Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
  `checkout.session.async_payment_failed`, `checkout.session.expired`,
  `charge.refunded`, `invoice.finalized`
  Stripe account: "Cook For Friends sandbox" (test mode, charges_enabled=false ✓)
- **STRIPE_WEBHOOK_SECRET**: Set in Vercel **Preview** env ✓
- **STRIPE_WEBHOOK_SECRET NOT set in Vercel Production** — classifier blocked `vercel env add ... production`.
  → **Needs Erick** (commands below).

### Step 3 — VIDEO vars
- `VIDEO_FAKE_ALLOWED=true`: Set in Vercel **Preview** env ✓
- `VIDEO_PROVIDER`: Existing Preview value could not be updated (classifier blocked `vercel env rm`).
  Current value unknown (was set 49 days ago). `.env.staging` shows `VIDEO_PROVIDER=mux`.
- **IMPORTANT**: At `cook-for-friends.vercel.app` (Vercel Production), fake video is **always blocked**
  by code: `if (process.env.VERCEL_ENV === 'production') return false`. Even if VIDEO_FAKE_ALLOWED=true
  and VIDEO_PROVIDER=fake are set in the Production Vercel env, lessons will NOT play the placeholder.
  → **For video testing, use a Preview deployment URL** (VERCEL_ENV=preview bypasses the guard).
  Preview redeploy triggered: `https://cook-for-friends-3vilk1s3y-ericks-projects-960ce4f0.vercel.app`
  (needs bypass secret to access — see Step 5 cron notes).
- **For the production URL checkout+portal test** (without video): STRIPE_WEBHOOK_SECRET in Production
  is the only blocker.

### Step 4 — Resend domain
- `EMAIL_FROM=onboarding@resend.dev` — Resend's default sending domain (not a custom domain).
- Domain verification: not applicable (default domain, no DNS records to verify).
- **Deliverability**: magic links and all transactional emails can ONLY be received by the Resend
  account owner email address. Using any other recipient address will silently fail (or bounce).
- D8 (custom sending domain) is still open. Fix: in Resend dashboard → Domains → add `cookforfriends.ca`
  (or staging subdomain), verify DNS, then update `EMAIL_FROM` env var.
- **For staging testing**: use the email address that owns the Resend account.
  Erick must confirm which email that is and add it to the checklist.

### Step 5 — Cron worker
- **NOT deployed** (confirmed).
  - `payload_jobs` table: 0 rows (no jobs have ever run)
  - SESSION.md 2026-10-18: "Needs from Erick: wrangler login + deploy" — never completed
  - Calling `/api/cron/jobs` with `.env.staging` CRON_SECRET → 401 (secret mismatch; secret is in
    Vercel Production but not the same as `.env.staging` value)
- **Commands for Erick** (cron worker deploy):
  ```bash
  cd /Users/erick/work/CookForFriends/infra/cron-worker
  # Node 22+ required for wrangler:
  nvm use 22
  pnpm exec wrangler login
  # Enter the CRON_SECRET from Vercel Production Settings > Environment Variables:
  pnpm exec wrangler secret put CRON_SECRET
  # Enter the bypass secret from Vercel > Project Settings > Deployment Protection:
  pnpm exec wrangler secret put VERCEL_BYPASS_SECRET
  pnpm exec wrangler deploy
  # Verify at next */5 cron tick:
  pnpm exec wrangler tail
  ```

### Step 6 — DEFERRED
Staging data cleanup deferred per Erick instruction 2026-12-05.
DB state at time of check: 4 courses (Macarons français, Pain au levain, Les bases de la pâtisserie,
Gâteaux de fête) published, 0 orders, 0 enrollments, 0 Payload jobs. No [E2E] or Test records found.

### Step 7 — Smoke test
**BLOCKED** until Erick runs the commands in "Needs Erick" section below.
Blockers:
1. STRIPE_WEBHOOK_SECRET not in Vercel Production → webhook fires 500 → no order created
2. VIDEO_PROVIDER not confirmed as `fake` in Preview → lesson placeholder might not play
3. Preview URL requires Vercel bypass secret → testing requires bypass or Production fix

### Step 8 — Checklist
Updated `/Users/erick/brain/outputs/2026-11-22-cff-staging-test-checklist.md` section 0
with current real state (see that file).

## Needs Erick — run these commands

**All from `/Users/erick/work/CookForFriends` unless noted.**

### A. STRIPE_WEBHOOK_SECRET in Vercel Production (staging URL fix)

```bash
# Webhook we_1UjICTQfLAgqrK3KDZXohyj1 is already created in Stripe test mode.
# The secret is at: /private/tmp/claude-501/s/685259545927/scratchpad/whsec.txt
# (session-scoped temp file — if gone, re-run: stripe webhook_endpoints retrieve we_1UjICTQfLAgqrK3KDZXohyj1 --format=json | jq .secret)
# Or get it from Stripe dashboard > Developers > Webhooks > we_1UjICTQfLAgqrK3KDZXohyj1 > Signing secret
WHSEC=$(cat /private/tmp/claude-501/s/685259545927/scratchpad/whsec.txt)
echo "$WHSEC" | vercel env add STRIPE_WEBHOOK_SECRET production
```

### B. VIDEO_PROVIDER fix for Preview (video test at Preview URL)

```bash
# Note: fake video does NOT work at cook-for-friends.vercel.app (VERCEL_ENV=production blocks it).
# To test lesson video, use the Preview URL with these vars:
vercel env rm VIDEO_PROVIDER preview --yes
echo "fake" | vercel env add VIDEO_PROVIDER preview
# Trigger a fresh Preview deploy to pick up the change:
vercel deploy --no-wait
```

### C. Redeploy Production to pick up STRIPE_WEBHOOK_SECRET

```bash
# After step A:
vercel redeploy https://cook-for-friends-hufjg2672-ericks-projects-960ce4f0.vercel.app --no-wait
# Then verify within 5 min: https://cook-for-friends.vercel.app should respond normally.
```

### D. Cron worker (see Step 5 above for full commands)

```bash
cd /Users/erick/work/CookForFriends/infra/cron-worker
nvm use 22
pnpm exec wrangler login
pnpm exec wrangler secret put CRON_SECRET
pnpm exec wrangler secret put VERCEL_BYPASS_SECRET
pnpm exec wrangler deploy
```

### E. Smoke test (after A + C are done)

Use an email you can receive at (Resend account owner email).

```bash
# 1. Open https://cook-for-friends.vercel.app/fr/cours
# 2. Buy "Les bases de la pâtisserie" ($49) with test card 4242 4242 4242 4242
# 3. Verify: order row in DB (staging Neon)
# 4. Check inbox for magic link, log in, /fr/compte shows course
# 5. Leave the order named "Smoke Test 2026-12-05" in DB (or delete)
```

## Done criteria
- [x] Stripe webhook created (we_1UjICTQfLAgqrK3KDZXohyj1, test mode)
- [x] STRIPE_WEBHOOK_SECRET set in Vercel Preview
- [x] VIDEO_FAKE_ALLOWED=true set in Vercel Preview
- [x] Resend state documented; magic-link inbox identified (Resend account owner)
- [x] Cron worker state confirmed NOT deployed; exact commands written for Erick
- [x] Neon branch + Vercel env identified and documented
- [x] DB state: clean (no E2E/test records; 4 demo courses intact)
- [x] Checklist section 0 updated
- [x] SESSION.md updated
- [ ] STRIPE_WEBHOOK_SECRET in Vercel Production — **needs Erick**
- [ ] Vercel Production redeploy after secret — **needs Erick**
- [ ] VIDEO_PROVIDER=fake confirmed in Preview — **needs Erick**
- [ ] Cron worker deployed — **needs Erick (wrangler login)**
- [ ] Smoke purchase verified — **needs Erick (after above)**
- [ ] Step 6 (data cleanup) — **DEFERRED**

/**
 * allowed-origins.ts — shared CSRF / origin allowlist helper.
 *
 * Used by:
 *   - payload.config.ts  (Payload `csrf` config key)
 *   - modules/identity/server/http.ts  (isAllowedOrigin for custom API routes)
 *
 * Allowlist sources (all deduplicated, all must be https):
 *   1. NEXT_PUBLIC_SITE_URL                 — primary deployment URL
 *   2. CSRF_ALLOWED_ORIGINS                 — comma-separated server env, e.g. aliases
 *   3. VERCEL_PROJECT_PRODUCTION_URL        — Vercel system env (hostname, no protocol)
 *   4. VERCEL_BRANCH_URL / VERCEL_URL       — Vercel preview/branch URL (hostname, no protocol)
 *
 * Returns [] when NEXT_PUBLIC_SITE_URL is HTTP (CI / local dev) so that
 * Payload CSRF enforcement is disabled in those environments, matching the
 * W4-12 behaviour.
 */

/**
 * Normalize a raw string to an `https://host` origin.
 * Accepts bare hostnames (Vercel system vars have no protocol) or full URLs.
 * Returns null for malformed input or non-https URLs.
 */
function toHttpsOrigin(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`)
    if (url.protocol !== "https:") return null
    // .origin strips path, query, fragment and trailing slash
    return url.origin
  } catch {
    return null
  }
}

/**
 * Build the list of allowed origins for CSRF / origin checks.
 *
 * Safe to call on both server and client (reads from process.env directly so
 * that it works before env.ts validation runs — e.g. at payload.config build
 * time — and also after, in route handlers).
 */
export function buildAllowedOrigins(): string[] {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? ""

  // HTTP site URL → CSRF enforcement disabled (CI / local dev).
  // SameSite=Lax provides the cross-site layer in that environment.
  if (!siteUrl.startsWith("https://")) return []

  const origins = new Set<string>()

  // 1. Primary deployment URL
  const site = toHttpsOrigin(siteUrl)
  if (site) origins.add(site)

  // 2. CSRF_ALLOWED_ORIGINS — server-side only, comma-separated list of
  //    additional https origins (e.g. vercel.app alias, www alias, apex).
  const extra = process.env.CSRF_ALLOWED_ORIGINS ?? ""
  for (const raw of extra.split(",")) {
    const o = toHttpsOrigin(raw)
    if (o) origins.add(o)
    // Invalid / http entries silently skipped — Zod validates at startup.
  }

  // 3. Vercel system env vars (available on Vercel deployments).
  //    These are bare hostnames without a protocol.
  for (const v of [
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_URL,
  ]) {
    if (!v) continue
    const o = toHttpsOrigin(v)
    if (o) origins.add(o)
  }

  return [...origins]
}

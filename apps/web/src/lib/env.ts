/**
 * env.ts — validated environment variables.
 *
 * Fail fast with a readable error when a required variable is missing.
 * All variables from MASTER_BUILD_SPEC §7 are declared here.
 *
 * NEVER export raw process.env — always use the typed exports from this file.
 */
import { z } from "zod"

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

// D2 (late-bound): mux | bunny | fake | none.
//  - none = video disabled (playback returns UPSTREAM)
//  - fake = in-memory adapter for CI/local/staging; boot error unless VIDEO_FAKE_ALLOWED=true.
//           NEVER set in production (W4 deploy checklist).
const videoProviderEnum = z.enum(["mux", "bunny", "fake", "none"])

/** Sender name shown in inboxes when EMAIL_FROM_NAME is missing or blank. */
const DEFAULT_EMAIL_FROM_NAME = "Cook For Friends"

// These characters would break (or inject into) the `Name <address>` From header.
const FORBIDDEN_IN_SENDER_NAME = /[\r\n\p{Zl}\p{Zp}<>"]/u

export const serverSchema = z.object({
  // Database
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_URL_DIRECT: z.string().min(1, "DATABASE_URL_DIRECT is required"),

  // Payload
  PAYLOAD_SECRET: z.string().min(32, "PAYLOAD_SECRET must be at least 32 chars"),

  // Stripe
  STRIPE_SECRET_KEY: z.string().startsWith("sk_", "STRIPE_SECRET_KEY must start with sk_"),
  STRIPE_WEBHOOK_SECRET: z
    .string()
    .min(1, "STRIPE_WEBHOOK_SECRET is required")
    .optional()
    .or(z.literal("")),
  STRIPE_TAX_ENABLED: z
    .string()
    .transform((v) => v === "true")
    .default("false"),
  STRIPE_TAX_CODE: z.string().optional(),

  // Resend / Email
  RESEND_API_KEY: z.string().min(1, "RESEND_API_KEY is required"),
  EMAIL_FROM: z.string().email("EMAIL_FROM must be a valid email"),
  // Display name only; EMAIL_FROM stays a bare address.
  EMAIL_FROM_NAME: z
    .string()
    .refine((v) => !FORBIDDEN_IN_SENDER_NAME.test(v), {
      message: 'EMAIL_FROM_NAME must not contain line breaks, <, > or "',
    })
    .optional()
    .transform((v) => v?.trim() || DEFAULT_EMAIL_FROM_NAME),
  EMAIL_REPLY_TO: z.string().email().optional().or(z.literal("")),

  // Cloudflare R2
  R2_ACCOUNT_ID: z.string().min(1, "R2_ACCOUNT_ID is required"),
  R2_ACCESS_KEY_ID: z.string().min(1, "R2_ACCESS_KEY_ID is required"),
  R2_SECRET_ACCESS_KEY: z.string().min(1, "R2_SECRET_ACCESS_KEY is required"),
  R2_BUCKET: z.string().min(1, "R2_BUCKET is required"),
  R2_PUBLIC_URL: z.string().url("R2_PUBLIC_URL must be a valid URL"),

  // Cron
  CRON_SECRET: z.string().min(32, "CRON_SECRET must be at least 32 chars"),

  // Video provider
  VIDEO_PROVIDER: videoProviderEnum.default("none"),
  VIDEO_FAKE_ALLOWED: z
    .string()
    .transform((v) => v === "true")
    .default("false"),

  // SEO — comma-separated hostnames allowed to be indexed (empty = nothing indexable)
  SEO_INDEXABLE_HOSTS: z.string().optional().default(""),
})
  .merge(
    // Mux — required when VIDEO_PROVIDER=mux
    z.object({
      MUX_TOKEN_ID: z.string().optional(),
      MUX_TOKEN_SECRET: z.string().optional(),
      MUX_SIGNING_KEY_ID: z.string().optional(),
      MUX_SIGNING_KEY_PRIVATE: z.string().optional(),
      MUX_WEBHOOK_SECRET: z.string().optional(),
    }),
  )
  .merge(
    // Bunny — required when VIDEO_PROVIDER=bunny
    z.object({
      BUNNY_LIBRARY_ID: z.string().optional(),
      BUNNY_API_KEY: z.string().optional(),
      BUNNY_TOKEN_KEY: z.string().optional(),
      BUNNY_CDN_HOST: z.string().optional(),
    }),
  )
  .merge(
    // Sentry — optional in development
    z.object({
      SENTRY_DSN: z.string().url().optional().or(z.literal("")),
      SENTRY_AUTH_TOKEN: z.string().optional(),
      SENTRY_ORG: z.string().optional(),
      SENTRY_PROJECT: z.string().optional(),
      SENTRY_ENVIRONMENT: z.string().optional(),
    }),
  )
  .merge(
    // W4-03a — CSP rollout switch (read directly in next.config.ts at build time)
    z.object({ CSP_MODE: z.enum(["enforce", "report-only"]).optional() }),
  )
  .merge(
    // W4-16 — additional CSRF / origin allowlist (comma-separated https origins).
    // e.g. "https://cook-for-friends.vercel.app,https://www.example.com"
    // Invalid or non-https entries are rejected at startup.
    z.object({
      CSRF_ALLOWED_ORIGINS: z
        .string()
        .optional()
        .default("")
        .refine(
          (v) => {
            if (!v) return true
            return v
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
              .every((raw) => {
                try {
                  const u = new URL(raw.startsWith("http") ? raw : `https://${raw}`)
                  return u.protocol === "https:"
                } catch {
                  return false
                }
              })
          },
          { message: "CSRF_ALLOWED_ORIGINS must be comma-separated https origins (e.g. https://alias.vercel.app)" },
        ),
    }),
  )
  .superRefine((data, ctx) => {
    // Validate video-provider-specific vars
    if (data.VIDEO_PROVIDER === "fake") {
      if (!data.VIDEO_FAKE_ALLOWED) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "VIDEO_PROVIDER=fake requires VIDEO_FAKE_ALLOWED=true (never in production)",
          path: ["VIDEO_PROVIDER"],
        })
      }
    } else if (data.VIDEO_PROVIDER === "mux") {
      const required = [
        "MUX_TOKEN_ID",
        "MUX_TOKEN_SECRET",
        "MUX_SIGNING_KEY_ID",
        "MUX_SIGNING_KEY_PRIVATE",
      ] as const
      for (const key of required) {
        if (!data[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${key} is required when VIDEO_PROVIDER=mux`,
            path: [key],
          })
        }
      }
    } else if (data.VIDEO_PROVIDER === "bunny") {
      if (!data.BUNNY_LIBRARY_ID) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "BUNNY_LIBRARY_ID is required when VIDEO_PROVIDER=bunny",
          path: ["BUNNY_LIBRARY_ID"],
        })
      }
    }
  })

const clientSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url("NEXT_PUBLIC_SITE_URL must be a valid URL"),
})

// ---------------------------------------------------------------------------
// Parse + fail fast
// ---------------------------------------------------------------------------

/**
 * On the server (Node.js), parse the full server schema.
 * On the client, only client-safe vars are available.
 */
function parseEnv() {
  // Skip validation in CI builds — Turbopack workers only forward NEXT_PUBLIC_*
  // vars, so we use NEXT_PUBLIC_SKIP_ENV_VALIDATION instead of SKIP_ENV_VALIDATION.
  if (process.env.NEXT_PUBLIC_SKIP_ENV_VALIDATION === "1") {
    return {
      server: {} as z.infer<typeof serverSchema>,
      client: {} as z.infer<typeof clientSchema>,
    }
  }

  const clientResult = clientSchema.safeParse({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  })

  if (!clientResult.success) {
    const messages = clientResult.error.issues
      .map((i) => `  • ${i.path.join(".")}: ${i.message}`)
      .join("\n")
    throw new Error(`❌ Missing / invalid client env vars:\n${messages}`)
  }

  // Server-side only
  if (typeof window !== "undefined") {
    return { server: {} as z.infer<typeof serverSchema>, client: clientResult.data }
  }

  const serverResult = serverSchema.safeParse(process.env)

  if (!serverResult.success) {
    const messages = serverResult.error.issues
      .map((i) => `  • ${i.path.join(".")}: ${i.message}`)
      .join("\n")
    throw new Error(`❌ Missing / invalid server env vars:\n${messages}`)
  }

  return { server: serverResult.data, client: clientResult.data }
}

const { server: _server, client: _client } = parseEnv()

// ---------------------------------------------------------------------------
// Typed exports
// ---------------------------------------------------------------------------

export const serverEnv = _server
export const clientEnv = _client

/** Convenience shorthand used by most server code. */
export const env = serverEnv

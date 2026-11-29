/**
 * Unit tests for buildAllowedOrigins() — W4-16.
 *
 * Tests env-var-driven origin list building, normalization, deduplication,
 * and the HTTP→[] gate. Also covers isAllowedOrigin() via the identity module.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest"

// We import the function under test after each env-setup block so that
// process.env mutations are visible (the module reads process.env at call time).
import { buildAllowedOrigins } from "../allowed-origins"
import { isAllowedOrigin } from "@/modules/identity/server/http"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type EnvPatch = Partial<Record<string, string>>

function withEnv(patch: EnvPatch, fn: () => void) {
  const original: EnvPatch = {}
  for (const key of Object.keys(patch)) {
    original[key] = process.env[key]
    if (patch[key] === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = patch[key]!
    }
  }
  try {
    fn()
  } finally {
    for (const [key, val] of Object.entries(original)) {
      if (val === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = val
      }
    }
  }
}

// Save original env keys we'll mutate
const ENV_KEYS = [
  "NEXT_PUBLIC_SITE_URL",
  "CSRF_ALLOWED_ORIGINS",
  "VERCEL_PROJECT_PRODUCTION_URL",
  "VERCEL_BRANCH_URL",
  "VERCEL_URL",
] as const

let savedEnv: Record<string, string | undefined> = {}

beforeEach(() => {
  savedEnv = {}
  for (const k of ENV_KEYS) {
    savedEnv[k] = process.env[k]
    delete process.env[k]
  }
})

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) {
      delete process.env[k]
    } else {
      process.env[k] = savedEnv[k]
    }
  }
})

// ---------------------------------------------------------------------------
// buildAllowedOrigins
// ---------------------------------------------------------------------------

describe("buildAllowedOrigins()", () => {
  describe("HTTP gate — returns [] so CSRF is disabled in CI/local", () => {
    it("returns [] when NEXT_PUBLIC_SITE_URL is http://", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000"
      expect(buildAllowedOrigins()).toEqual([])
    })

    it("returns [] when NEXT_PUBLIC_SITE_URL is absent", () => {
      expect(buildAllowedOrigins()).toEqual([])
    })

    it("returns [] when NEXT_PUBLIC_SITE_URL is empty string", () => {
      process.env.NEXT_PUBLIC_SITE_URL = ""
      expect(buildAllowedOrigins()).toEqual([])
    })
  })

  describe("NEXT_PUBLIC_SITE_URL normalization", () => {
    it("includes the https site URL as an origin (no trailing slash)", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://cook-for-friends-ericks-projects-960ce4f0.vercel.app"
      const result = buildAllowedOrigins()
      expect(result).toContain("https://cook-for-friends-ericks-projects-960ce4f0.vercel.app")
    })

    it("strips trailing slash from NEXT_PUBLIC_SITE_URL", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://example.com/"
      const result = buildAllowedOrigins()
      expect(result).toContain("https://example.com")
      expect(result.every((o) => !o.endsWith("/"))).toBe(true)
    })

    it("strips path from NEXT_PUBLIC_SITE_URL", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://example.com/some/path"
      const result = buildAllowedOrigins()
      expect(result).toContain("https://example.com")
    })
  })

  describe("CSRF_ALLOWED_ORIGINS", () => {
    it("adds valid https origins from CSRF_ALLOWED_ORIGINS", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
      process.env.CSRF_ALLOWED_ORIGINS = "https://alias.vercel.app,https://www.example.com"
      const result = buildAllowedOrigins()
      expect(result).toContain("https://alias.vercel.app")
      expect(result).toContain("https://www.example.com")
    })

    it("ignores empty entries in CSRF_ALLOWED_ORIGINS", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
      process.env.CSRF_ALLOWED_ORIGINS = "https://alias.vercel.app,,  "
      const result = buildAllowedOrigins()
      expect(result).toContain("https://alias.vercel.app")
      expect(result.length).toBe(2) // primary + alias
    })

    it("skips http entries in CSRF_ALLOWED_ORIGINS silently", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
      process.env.CSRF_ALLOWED_ORIGINS = "http://evil.example.com"
      const result = buildAllowedOrigins()
      expect(result).not.toContain("http://evil.example.com")
      expect(result).toEqual(["https://primary.vercel.app"])
    })

    it("skips malformed entries in CSRF_ALLOWED_ORIGINS silently", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
      process.env.CSRF_ALLOWED_ORIGINS = "not a url at all!!!"
      // "not a url at all!!!" → toHttpsOrigin prepends https:// → new URL throws → null
      const result = buildAllowedOrigins()
      expect(result).toEqual(["https://primary.vercel.app"])
    })

    it("accepts bare hostname in CSRF_ALLOWED_ORIGINS and treats as https", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
      process.env.CSRF_ALLOWED_ORIGINS = "cook-for-friends.vercel.app"
      const result = buildAllowedOrigins()
      expect(result).toContain("https://cook-for-friends.vercel.app")
    })
  })

  describe("Vercel system env vars", () => {
    it("adds https origin from VERCEL_PROJECT_PRODUCTION_URL (bare hostname)", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
      process.env.VERCEL_PROJECT_PRODUCTION_URL = "cook-for-friends.vercel.app"
      const result = buildAllowedOrigins()
      expect(result).toContain("https://cook-for-friends.vercel.app")
    })

    it("adds https origin from VERCEL_BRANCH_URL", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
      process.env.VERCEL_BRANCH_URL = "cook-for-friends-git-main.vercel.app"
      const result = buildAllowedOrigins()
      expect(result).toContain("https://cook-for-friends-git-main.vercel.app")
    })

    it("adds https origin from VERCEL_URL", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
      process.env.VERCEL_URL = "cook-for-friends-abc123.vercel.app"
      const result = buildAllowedOrigins()
      expect(result).toContain("https://cook-for-friends-abc123.vercel.app")
    })
  })

  describe("deduplication", () => {
    it("deduplicates when CSRF_ALLOWED_ORIGINS repeats NEXT_PUBLIC_SITE_URL", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
      process.env.CSRF_ALLOWED_ORIGINS = "https://primary.vercel.app"
      const result = buildAllowedOrigins()
      expect(result.filter((o) => o === "https://primary.vercel.app")).toHaveLength(1)
    })

    it("deduplicates across all three sources", () => {
      process.env.NEXT_PUBLIC_SITE_URL = "https://cook-for-friends.vercel.app"
      process.env.CSRF_ALLOWED_ORIGINS = "https://cook-for-friends.vercel.app"
      process.env.VERCEL_PROJECT_PRODUCTION_URL = "cook-for-friends.vercel.app"
      const result = buildAllowedOrigins()
      expect(result.filter((o) => o === "https://cook-for-friends.vercel.app")).toHaveLength(1)
    })
  })
})

// ---------------------------------------------------------------------------
// isAllowedOrigin — integration with buildAllowedOrigins
// ---------------------------------------------------------------------------

describe("isAllowedOrigin()", () => {
  function req(url: string, origin: string | null): Request {
    const headers = new Headers()
    if (origin !== null) headers.set("origin", origin)
    return new Request(url, { headers })
  }

  it("allows requests with no Origin header (non-browser client)", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
    expect(isAllowedOrigin(req("https://primary.vercel.app/api/checkout", null))).toBe(true)
  })

  it("allows same-origin request (request URL origin always trusted)", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
    expect(
      isAllowedOrigin(req("https://primary.vercel.app/api/checkout", "https://primary.vercel.app")),
    ).toBe(true)
  })

  it("allows origin in CSRF_ALLOWED_ORIGINS (alias scenario — W4-16 root cause)", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://cook-for-friends-ericks-projects-960ce4f0.vercel.app"
    process.env.CSRF_ALLOWED_ORIGINS = "https://cook-for-friends.vercel.app"
    expect(
      isAllowedOrigin(
        req(
          "https://cook-for-friends-ericks-projects-960ce4f0.vercel.app/api/checkout",
          "https://cook-for-friends.vercel.app",
        ),
      ),
    ).toBe(true)
  })

  it("allows origin from Vercel system env", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://cook-for-friends-ericks-projects-960ce4f0.vercel.app"
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "cook-for-friends.vercel.app"
    expect(
      isAllowedOrigin(
        req(
          "https://cook-for-friends-ericks-projects-960ce4f0.vercel.app/api/checkout",
          "https://cook-for-friends.vercel.app",
        ),
      ),
    ).toBe(true)
  })

  it("rejects unknown origin", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://primary.vercel.app"
    expect(
      isAllowedOrigin(req("https://primary.vercel.app/api/checkout", "https://attacker.example.com")),
    ).toBe(false)
  })

  it("rejects when NEXT_PUBLIC_SITE_URL is http and an origin is sent (csrf disabled path)", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000"
    // buildAllowedOrigins() returns []; allowed set = {request URL origin only}
    // request URL is https so set = {"https://localhost:3000"} but origin is http — rejected
    // (this combination can't happen in a real browser, but validates the guard)
    expect(
      isAllowedOrigin(
        req("https://localhost:3000/api/checkout", "https://attacker.example.com"),
      ),
    ).toBe(false)
  })
})

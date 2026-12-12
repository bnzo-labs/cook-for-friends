import { describe, expect, it, vi } from "vitest"

// env.ts parses process.env at import; skip that, we only test the exported schema.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SKIP_ENV_VALIDATION = "1"
})

import { serverSchema } from "@/lib/env"

const base = {
  DATABASE_URL: "postgres://x",
  DATABASE_URL_DIRECT: "postgres://x",
  PAYLOAD_SECRET: "a".repeat(32),
  STRIPE_SECRET_KEY: "sk_test_x",
  RESEND_API_KEY: "re_x",
  EMAIL_FROM: "a@example.com",
  R2_ACCOUNT_ID: "acc",
  R2_ACCESS_KEY_ID: "k",
  R2_SECRET_ACCESS_KEY: "s",
  R2_BUCKET: "b",
  R2_PUBLIC_URL: "https://example.com",
  CRON_SECRET: "c".repeat(32),
}

describe("env EMAIL_FROM_NAME", () => {
  it.each([
    ["missing", {}],
    ["empty", { EMAIL_FROM_NAME: "" }],
    ["only spaces", { EMAIL_FROM_NAME: "   " }],
  ])("%s falls back to the default name", (_label, vars) => {
    expect(serverSchema.parse({ ...base, ...vars }).EMAIL_FROM_NAME).toBe("Cook For Friends")
  })

  it("keeps a custom name, trimmed", () => {
    const r = serverSchema.parse({ ...base, EMAIL_FROM_NAME: "  L'Atelier Démo " })
    expect(r.EMAIL_FROM_NAME).toBe("L'Atelier Démo")
  })

  it.each([
    ["LF", "Demo\nBcc: x@example.com"],
    ["CR", "Demo\rName"],
    ["trailing LF", "Demo\n"],
    ["Unicode line separator", `Demo${String.fromCharCode(0x2028)}Name`],
    ["<", "Demo < Name"],
    [">", "Demo > Name"],
    ["double quote", 'Demo "Name"'],
  ])("rejects a name with %s", (_label, name) => {
    const r = serverSchema.safeParse({ ...base, EMAIL_FROM_NAME: name })
    expect(r.success).toBe(false)
    expect(r.error?.issues).toEqual([
      expect.objectContaining({
        path: ["EMAIL_FROM_NAME"],
        message: 'EMAIL_FROM_NAME must not contain line breaks, <, > or "',
      }),
    ])
  })

  it("EMAIL_FROM still rejects an address with a display name", () => {
    const r = serverSchema.safeParse({ ...base, EMAIL_FROM: "Demo <a@example.com>" })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.path).toEqual(["EMAIL_FROM"])
  })
})

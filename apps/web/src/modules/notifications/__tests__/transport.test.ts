import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Resend SDK stub: records the payload, never touches the network.
const { send } = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock("resend", () => ({
  Resend: class {
    emails = { send }
  },
}))

const VALID_ENV = {
  NEXT_PUBLIC_SKIP_ENV_VALIDATION: "0",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  DATABASE_URL: "postgres://x",
  DATABASE_URL_DIRECT: "postgres://x",
  PAYLOAD_SECRET: "a".repeat(32),
  STRIPE_SECRET_KEY: "sk_test_x",
  RESEND_API_KEY: "re_x",
  EMAIL_FROM: "orders@example.com",
  R2_ACCOUNT_ID: "acc",
  R2_ACCESS_KEY_ID: "k",
  R2_SECRET_ACCESS_KEY: "s",
  R2_BUCKET: "b",
  R2_PUBLIC_URL: "https://example.com",
  CRON_SECRET: "c".repeat(32),
  VIDEO_PROVIDER: "none",
}

/** Send one email through the production transport; env.ts parses the real schema. */
async function sendWithName(name: string | undefined): Promise<void> {
  vi.stubEnv("EMAIL_FROM_NAME", name)
  const { getEmailTransport } = await import("../server/transport")
  await getEmailTransport()({ to: "to@example.com", subject: "s", html: "<p>h</p>", text: "t" })
}

describe("Resend transport sender", () => {
  beforeEach(() => {
    vi.resetModules()
    send.mockReset().mockResolvedValue({ data: { id: "email-1" }, error: null })
    for (const [key, value] of Object.entries(VALID_ENV)) vi.stubEnv(key, value)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.each([
    ["missing", undefined, "Cook For Friends <orders@example.com>"],
    ["empty", "", "Cook For Friends <orders@example.com>"],
    ["custom", "Demo Kitchen", "Demo Kitchen <orders@example.com>"],
  ])("%s name: exact from value", async (_label, name, from) => {
    await sendWithName(name)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0]?.[0]).toMatchObject({ from, to: "to@example.com" })
  })

  it("fails at startup with a readable error when the name is invalid", async () => {
    await expect(sendWithName("Demo <x>")).rejects.toThrow(
      'EMAIL_FROM_NAME must not contain line breaks, <, > or "',
    )
    expect(send).not.toHaveBeenCalled()
  })
})

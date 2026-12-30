import { withPayload } from "@payloadcms/next/withPayload"
import { expect, it } from "vitest"
import { scopePayloadHints } from "../payload-hint-headers"

it("moves the installed Payload theme headers to admin and preserves all other headers", async () => {
  const security = { source: "/:path*", headers: [{ key: "Vary", value: "Origin" }] }
  const api = { source: "/api/:path*", headers: [{ key: "Accept-CH", value: "Width" }] }
  const rules = await withPayload({ headers: async () => [security, api] }).headers!()
  const hints = ["Accept-CH", "Vary", "Critical-CH"].map(key => ({
    key, value: "Sec-CH-Prefers-Color-Scheme",
  }))
  const other = rules.map(rule => ({
    ...rule,
    headers: rule.headers.filter(header => header.value !== hints[0]!.value),
  }))
  expect(scopePayloadHints(rules)).toEqual([
    ...other,
    { source: "/admin", headers: hints },
    { source: "/admin/:path*", headers: hints },
  ])
})

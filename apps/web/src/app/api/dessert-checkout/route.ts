import { isShopEnabled } from "@/lib/shop"
import { errorIdentifiers } from "@/lib/log-error"
import { createHash } from "node:crypto"
import { cartCookieHeader, newCartToken, readCartToken } from "@/modules/commerce"
import { CheckoutError, dessertCheckout } from "@/modules/desserts"
import {
  clientIp,
  consumeRateLimit,
  forbiddenOrigin,
  isAllowedOrigin,
  jsonResponse,
  readBody,
} from "@/modules/identity"

export const runtime = "nodejs"

export async function POST(request: Request) {
  if (!isShopEnabled()) return new Response(null, { status: 404 })
  if (!isAllowedOrigin(request)) return forbiddenOrigin()
  const existing = readCartToken(request.headers)
  const token = existing ?? newCartToken()
  const cookie: Record<string, string> = existing ? {} : { "set-cookie": cartCookieHeader(token) }
  try {
    const limit = await consumeRateLimit({
      scope: "ip",
      namespace: "dessert-checkout",
      limit: 10,
      windowSeconds: 3600,
      key: clientIp(request.headers),
    })
    if (!limit.allowed)
      return jsonResponse(
        429,
        { ok: false, error: { code: "RATE_LIMITED" } },
        { ...cookie, "retry-after": String(limit.retryAfterSeconds) },
      )
    const data = await dessertCheckout(await readBody(request), createHash("sha256").update(token).digest("hex"))
    return jsonResponse(200, { ok: true, data }, cookie)
  } catch (error) {
    if (error instanceof CheckoutError)
      return jsonResponse(error.status, { ok: false, error: { code: error.code } }, cookie)
    console.error("dessert.checkout.failed", errorIdentifiers(error))
    return jsonResponse(500, { ok: false, error: { code: "UPSTREAM" } }, cookie)
  }
}

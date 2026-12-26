import { getPayload } from "@/lib/payload"
import { cartDigest } from "./own-reservation"

export interface LatestOrderState {
  /**
   * paid: paid, ready or completed. pending: still waiting for the payment event.
   * none: no order, or the newest one expired, was cancelled or refunded.
   */
  state: "paid" | "pending" | "none"
  /** Stripe session id, set only when `state` is `paid` (for the link to the confirmation). */
  sessionId: string | null
}

const NONE: LatestOrderState = { state: "none", sessionId: null }

/**
 * The state of the newest order of this cart cookie. Status and session id only, nothing
 * personal. The cart page uses it to avoid telling a customer who has paid that no payment was made.
 */
export async function getLatestOrderState(cartToken: string | null): Promise<LatestOrderState> {
  if (!cartToken) return NONE
  const payload = await getPayload()
  const { docs } = await payload.find({
    collection: "dessert-orders",
    where: { cartToken: { equals: cartDigest(cartToken) } },
    sort: "-createdAt",
    limit: 1,
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const order = docs[0]
  if (!order) return NONE
  if (order.status === "paid" || order.status === "ready" || order.status === "completed")
    return { state: "paid", sessionId: order.stripeCheckoutSessionId ?? null }
  // A pending order stays pending until the payment event or the expiry event arrives, even
  // after its reservation lapsed: a late payment is still accepted.
  if (order.status === "pending") return { state: "pending", sessionId: null }
  return NONE
}

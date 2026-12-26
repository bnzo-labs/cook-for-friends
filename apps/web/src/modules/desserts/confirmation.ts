import { timingSafeEqual } from "node:crypto"
import { getPayload } from "@/lib/payload"
import type { Locale } from "@/i18n/locales"
import { cartDigest } from "./own-reservation"

export type ConfirmationStatus = "paid" | "pending" | "refunded"

export interface DessertConfirmation {
  status: ConfirmationStatus
  number: string | null
  email: string
  method: "pickup" | "delivery"
  /** YYYY-MM-DD, Montréal calendar. */
  date: string
  /** `start` and `end` are present only when the owner shows hours. */
  window: { label: string; start?: string; end?: string }
  lines: { name: string; flavour: string; size: string | null; quantity: number; unitPrice: number }[]
  /** Integer CAD cents. */
  subtotal: number
  deliveryFee: number
  /** GST + QST. Zero until the payment is settled. */
  tax: number
  /** Includes tax once paid. Before that it excludes Stripe tax. */
  total: number
  pickupAddress: string | null
  address: string | null
  postalCode: string | null
}

const SESSION_ID = /^cs_[A-Za-z0-9_]{1,200}$/
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/**
 * The order behind a Stripe return, for the confirmation page. Returns `null` unless the
 * session id matches an order AND the browser's cart cookie matches that order's digest, so a
 * leaked or guessed session id shows nothing personal. Cancelled and expired orders give `null` too.
 */
export async function getDessertConfirmation(
  sessionId: string | null | undefined,
  cartToken: string | null,
  locale: Locale,
): Promise<DessertConfirmation | null> {
  if (!sessionId || !cartToken || !SESSION_ID.test(sessionId)) return null
  const payload = await getPayload()
  const { docs } = await payload.find({
    collection: "dessert-orders",
    where: { stripeCheckoutSessionId: { equals: sessionId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = docs[0]
  if (!order || !same(order.cartToken, cartDigest(cartToken))) return null
  const status: ConfirmationStatus | null =
    order.status === "paid" || order.status === "ready" || order.status === "completed"
      ? "paid"
      : order.status === "pending" || order.status === "refunded"
        ? order.status
        : null
  if (!status) return null
  const settings = await payload.findGlobal({ slug: "dessert-settings", locale, depth: 0, overrideAccess: true })
  const { start, end, label } = order.window
  return {
    status,
    number: order.number ?? null,
    email: order.email,
    method: order.method,
    date: order.date,
    window: settings.showHours ? { label, start, end } : { label },
    lines: order.lines.map((l) => ({
      name: l.name,
      flavour: l.flavour,
      size: l.size ?? null,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
    })),
    subtotal: order.lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0),
    deliveryFee: order.deliveryFee,
    tax: status === "pending" ? 0 : order.taxGst + order.taxQst,
    total: order.total,
    pickupAddress: order.pickupAddress ?? null,
    address: order.address ?? null,
    postalCode: order.postalCode ?? null,
  }
}

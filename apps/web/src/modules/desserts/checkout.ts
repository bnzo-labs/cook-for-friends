import { errorIdentifiers } from "@/lib/log-error"
import fr from "@/i18n/messages/fr.json"
import en from "@/i18n/messages/en.json"
import { sql } from "@payloadcms/db-postgres/drizzle"
import { notificationEmail } from "./notification-email"
import type Stripe from "stripe"
import { z } from "zod"
import { getStripeClient } from "@/lib/stripe"
import { withTransaction } from "@/lib/tx"
import type { Dessert, DessertOrder, DessertSetting } from "@/payload-types"
import { availableDates, inDeliveryArea, type BookedCounts } from "./schedule"
import { counts, lockWindow } from "./reservations"

const paths = {
  fr: ["/desserts/merci", "/desserts/panier"],
  en: ["/desserts/thank-you", "/desserts/cart"],
} as const
const text = (max: number) => z.string().trim().min(1).max(max)
const line = z.object({
  dessertId: z.number().int().positive().max(2147483647),
  variantId: text(128),
  quantity: z.number().int().min(1).max(99),
})
const schema = z.object({
  locale: z.enum(["fr", "en"]),
  name: text(200),
  email: text(254).email(),
  phone: text(64),
  method: z.enum(["pickup", "delivery"]),
  date: z.string().regex(/^\d{4}-\d\d-\d\d$/),
  windowKey: text(128),
  address: z.unknown().optional(),
  postalCode: z.unknown().optional(),
  lines: z.array(line).min(1).max(30),
})
type Cart = z.infer<typeof schema>
export class CheckoutError extends Error {
  constructor(
    readonly code: string,
    readonly status = 409,
  ) {
    super(code)
  }
}
export function parseCart(body: unknown) {
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new CheckoutError("VALIDATION", 400)
  const merged = new Map<string, z.infer<typeof line>>()
  for (const item of parsed.data.lines) {
    const key = item.dessertId + ":" + item.variantId
    item.quantity += merged.get(key)?.quantity ?? 0
    if (item.quantity > 99) throw new CheckoutError("VALIDATION", 400)
    merged.set(key, item)
  }
  return { ...parsed.data, lines: [...merged.values()] }
}

export function price(cart: Cart, docs: Dessert[], settings: DessertSetting) {
  const lines = cart.lines.map(({ dessertId, variantId, quantity }) => {
    const dessert = docs.find((d) => d.id === dessertId)
    if (dessert?.status !== "published") throw new CheckoutError("DESSERT_UNAVAILABLE")
    const variant = dessert.variants.find((v) => v.id === variantId)
    if (!variant?.active) throw new CheckoutError("VARIANT_UNAVAILABLE")
    const { flavour, size, price } = variant
    if (typeof flavour !== "object" || !flavour?.active) throw new CheckoutError("FLAVOUR_UNAVAILABLE")
    return { dessertId, variantId, quantity, name: dessert.title, flavour: flavour.name, size, unitPrice: price }
  })
  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0)
  if (subtotal < settings.minimumOrder) throw new CheckoutError("UNDER_MINIMUM")
  if (cart.method === "pickup")
    return { lines, total: subtotal, deliveryFee: 0, pickupAddress: settings.pickupAddress }
  const postal = text(7).safeParse(cart.postalCode)
  if (
    !postal.success ||
    !/^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTVWXYZ] ?\d[ABCEGHJ-NPRSTVWXYZ]\d$/i.test(postal.data)
  )
    throw new CheckoutError("INVALID_POSTAL_CODE", 400)
  if (!inDeliveryArea(postal.data, settings.deliveryArea)) throw new CheckoutError("OUTSIDE_DELIVERY_AREA")
  const address = text(500).safeParse(cart.address)
  if (!address.success) throw new CheckoutError("ADDRESS_REQUIRED", 400)
  return {
    lines,
    total: subtotal + settings.deliveryFee,
    deliveryFee: settings.deliveryFee,
    address: address.data,
    postalCode: postal.data.toUpperCase(),
  }
}

export function chooseWindow(
  { method, date, windowKey }: Cart,
  s: DessertSetting,
  booked: BookedCounts,
  now: Date,
) {
  const find = (settings: DessertSetting, counts: BookedCounts) =>
    availableDates(settings, counts, now)
      [method].find((d) => d.date === date)
      ?.windows.find((w) => w.key === windowKey)
  const window = find(s, booked)
  if (window) return { key: window.key, label: window.label?.trim() || window.key, start: window.start, end: window.end }
  if (find(s, {})) throw new CheckoutError("WINDOW_FULL")
  if (find({ ...s, noticeHours: 0 }, {})) throw new CheckoutError("WINDOW_TOO_EARLY")
  throw new CheckoutError("WINDOW_CLOSED")
}

const collection = "dessert-orders"
async function reserve(cart: Cart, cartToken: string) {
  return withTransaction(async ({ db, tx: { req } }) => {
    const { payload } = req
    const { method, date, locale, name, email, phone } = cart
    const slot = { method, date, window: { key: cart.windowKey } }
    await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${cartToken},1))`)
    await lockWindow(db, slot)
    const settings = await payload.findGlobal({ slug: "dessert-settings", locale, depth: 0, req })
    const site = await payload.findGlobal({ slug: "site-settings", depth: 0, req })
    if (!settings.orderingOpen || !notificationEmail(settings.notifyEmail, site.contactEmail)) {
      throw new CheckoutError("ORDERING_CLOSED", 403)
    }
    const { docs } = await payload.find({
      collection: "desserts",
      locale,
      req,
      depth: 1,
      pagination: false,
      where: { id: { in: cart.lines.map((l) => l.dessertId) } },
    })
    const snapshot = price(cart, docs, settings)
    const previous = await db.execute<{ id: number; stripe_checkout_session_id: string | null }>(
      sql`SELECT id,stripe_checkout_session_id FROM dessert_orders WHERE cart_token=${cartToken} AND status='pending' FOR UPDATE`,
    )
    for (const row of previous.rows)
      await payload.update({ collection, req, id: row.id, data: { status: "expired" } })
    const now = new Date()
    const window = chooseWindow(cart, settings, await counts(db, now, slot), now)
    const expires = Math.floor(+now / 1000) + 31 * 60
    const reservedUntil = new Date((expires + 300) * 1000).toISOString()
    const order = await payload.create({
      collection,
      req,
      data: {
        ...snapshot,
        name,
        email,
        phone,
        locale,
        date,
        method,
        window,
        cartToken,
        status: "pending",
        reservedUntil,
        taxGst: 0,
        taxQst: 0,
      },
    })
    await payload.update({
      collection,
      req,
      id: order.id,
      data: { number: "CFF-D-" + String(order.id).padStart(6, "0") },
    })
    return { order, settings, chargeTaxes: site.chargeTaxes === true, expires, previous: previous.rows }
  })
}

export function sessionParams(
  o: DessertOrder,
  s: DessertSetting,
  expires: number,
  chargeTaxes: boolean,
): Stripe.Checkout.SessionCreateParams {
  const metadata = { kind: "dessert", orderId: String(o.id), cartToken: o.cartToken }
  const base = new URL(process.env.NEXT_PUBLIC_SITE_URL!).origin + "/" + o.locale
  const [success, cancel] = paths[o.locale]
  const item = (name: string, unit_amount: number, quantity: number, tax?: string | null) => ({
    quantity,
    price_data: {
      currency: "cad",
      unit_amount,
      tax_behavior: "exclusive" as const,
      product_data: { name, ...(tax?.trim() && { tax_code: tax.trim() }) },
    },
  })
  const line_items = o.lines.map((l) =>
    item([l.name, l.flavour, l.size].filter(Boolean).join(" — "), l.unitPrice, l.quantity, s.dessertTaxCategory),
  )
  if (o.deliveryFee)
    line_items.push(item({ fr, en }[o.locale].desserts.deliveryFee, o.deliveryFee, 1, s.deliveryTaxCategory))
  return {
    mode: "payment",
    expires_at: expires,
    line_items,
    customer_email: o.email,
    locale: o.locale === "fr" ? "fr-CA" : "en",
    payment_method_types: ["card"],
    metadata,
    payment_intent_data: { metadata },
    invoice_creation: { enabled: true, invoice_data: { metadata } },
    ...(chargeTaxes && { automatic_tax: { enabled: true } }),
    success_url: base + success + "?session_id={CHECKOUT_SESSION_ID}",
    cancel_url: base + cancel,
  }
}

async function expire(id: string, orderId: number) {
  try {
    await getStripeClient().checkout.sessions.expire(id)
  } catch (error) {
    console.warn("dessert.session.expire_failed", { orderId, ...errorIdentifiers(error) })
  }
}

// A second checkout can supersede this one while Stripe is responding.
async function finish(id: number, sessionId?: string) {
  return withTransaction(async ({ db, tx: { req } }) => {
    const { rows } = await db.execute(
      sql`SELECT id FROM dessert_orders WHERE id=${id} AND status='pending' FOR UPDATE`,
    )
    if (!rows.length) return false
    await req.payload.update({
      collection,
      id,
      req,
      data: sessionId ? { stripeCheckoutSessionId: sessionId } : { status: "expired" },
    })
    return true
  })
}

export async function dessertCheckout(body: unknown, token: string) {
  const { order, settings, chargeTaxes, expires, previous } = await reserve(parseCart(body), token)
  let session: Stripe.Checkout.Session | undefined
  try {
    for (const row of previous) if (row.stripe_checkout_session_id) await expire(row.stripe_checkout_session_id, row.id)
    session = await getStripeClient().checkout.sessions.create(sessionParams(order, settings, expires, chargeTaxes), {
      idempotencyKey: "dessert-checkout-" + order.id,
    })
    if (!session.url || !(await finish(order.id, session.id))) throw new CheckoutError("SESSION_UNAVAILABLE", 502)
    return { checkoutUrl: session.url, reservedUntil: order.reservedUntil }
  } catch (error) {
    console.error("dessert.session.failed", { orderId: order.id, ...errorIdentifiers(error) })
    try {
      await finish(order.id)
    } finally {
      if (session) await expire(session.id, order.id)
    }
    throw new CheckoutError("SESSION_UNAVAILABLE", 502)
  }
}

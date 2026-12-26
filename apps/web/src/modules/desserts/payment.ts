import { notifyPaid, notifyRefund } from "./notify"
import { readTaxes } from "@/lib/stripe-taxes"
import { sql } from "@payloadcms/db-postgres/drizzle"
import type Stripe from "stripe"
import { getStripeClient } from "@/lib/stripe"
import type { TxScope } from "@/lib/tx"
import type { DessertOrder } from "@/payload-types"
import { counts, lockWindow } from "./reservations"

const collection = "dessert-orders"
type Result = { outcome: "applied" | "refunded" | "skipped"; note?: string }
const skipped: Result = { outcome: "skipped" }
const ref = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id)
const refundRow = (r: Stripe.Refund) => ({
  stripeRefundId: r.id,
  amount: r.amount,
  reason: r.reason,
  date: new Date(r.created * 1000).toISOString(),
})

// Prices exclude tax. Stripe computes it only after the customer supplies billing details.
export function paymentAmounts(
  expected: number,
  session: Pick<Stripe.Checkout.Session, "amount_subtotal" | "amount_total" | "currency" | "total_details">,
) {
  const tax = session.total_details?.amount_tax ?? 0
  const total = expected + tax
  if (
    session.currency !== "cad" ||
    session.amount_total !== total ||
    !Number.isSafeInteger(tax) ||
    tax < 0 ||
    (session.amount_subtotal != null && session.amount_subtotal !== expected)
  )
    return null
  return { total, tax }
}

export function isDessertEvent(event: Stripe.Event) {
  return (event.data.object as { metadata?: Stripe.Metadata }).metadata?.kind === "dessert"
}

export async function refundOversell(intent: string, total: number): Promise<Stripe.Refund> {
  const { refunds } = getStripeClient()
  try {
    return await refunds.create(
      { payment_intent: intent, amount: total },
      { idempotencyKey: "dessert-oversell-" + intent },
    )
  } catch (error) {
    if ((error as { code?: string } | null)?.code !== "charge_already_refunded") throw error
    // Stripe may have outlived both the rolled-back transaction and the idempotency key.
    const { data } = await refunds.list({ payment_intent: intent, limit: 100 })
    const existing = data.find((r) => r.status === "succeeded" || r.status === "pending")
    if (!existing) throw error
    return existing
  }
}

export async function prepareDessertEvent(event: Stripe.Event) {
  const obj = event.data.object as Stripe.Charge | Stripe.Checkout.Session | Stripe.Invoice
  const id = Number(obj.metadata?.orderId)
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Invalid dessert order reference")
  const session = obj as Stripe.Checkout.Session
  const taxes =
    (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") &&
    session.payment_status === "paid"
      ? await readTaxes(session, getStripeClient)
      : { gst: 0, qst: 0 }
  let refunds: Stripe.Refund[] = []
  if (event.type === "charge.refunded") {
    const charge = obj as Stripe.Charge
    if (charge.refunds && !charge.refunds.has_more) refunds = charge.refunds.data
    else
      for await (const refund of getStripeClient().refunds.list({ charge: charge.id, limit: 100 }))
        refunds.push(refund)
  }
  return async ({ db, tx: { req } }: TxScope): Promise<Result> => {
    const { payload } = req
    const read = () => payload.findByID({ collection, id, req, depth: 0 })
    // Window first, then row, in the same order as checkout. Read status after waiting.
    const slot = await read()
    await lockWindow(db, slot)
    await db.execute(sql`SELECT id FROM dessert_orders WHERE id=${id} FOR UPDATE`)
    const order = await read()
    if (order.cartToken !== obj.metadata?.cartToken) throw new Error("Invalid dessert cart reference")
    async function save(data: Partial<DessertOrder>, outcome: Result["outcome"] = "applied", refunded = 0) {
      const saved = await payload.update({ collection, id, req, data })
      if (data.status === "paid") await notifyPaid({ req }, saved)
      if (outcome === "refunded") await notifyRefund({ req }, saved, "oversell")
      if (order.status === "cancelled" && data.status === "refunded")
        await notifyRefund({ req }, saved, "cancelled")
      // A completed order refunded here (for example after a lost save in the staff action) uses the same mail key.
      if (order.status === "completed" && data.status === "refunded" && refunded > 0)
        await notifyRefund({ req }, saved, "refunded", refunded)
      return { outcome }
    }
    if (event.type === "invoice.finalized") {
      const invoice = obj as Stripe.Invoice
      if (order.stripeInvoiceId && order.stripeInvoiceId !== invoice.id) return skipped
      return save({ stripeInvoiceId: invoice.id, invoicePdfUrl: invoice.invoice_pdf })
    }
    if (event.type === "charge.refunded") {
      const charge = obj as Stripe.Charge
      if (!order.stripePaymentIntentId) throw new Error("Dessert payment not recorded yet")
      if (order.stripePaymentIntentId !== ref(charge.payment_intent)) return skipped
      const rows = order.refunds ?? []
      const known = new Set(rows.map((r) => r.stripeRefundId))
      const added = refunds
        .filter((r) => !known.has(r.id) && r.status !== "failed" && r.status !== "canceled")
        .map(refundRow)
      const full = charge.refunded || charge.amount_refunded >= charge.amount
      if (!added.length && (!full || order.status === "refunded")) return skipped
      const amount = added.reduce((sum, r) => sum + r.amount, 0)
      return save({ refunds: [...rows, ...added], ...(full && { status: "refunded" }) }, "applied", amount)
    }
    if (order.stripeCheckoutSessionId !== session.id) {
      if (session.payment_status === "paid") throw new Error("Dessert session mismatch")
      if (order.stripeCheckoutSessionId) return skipped
    }
    if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
      return order.status === "pending" ? save({ status: "expired" }) : skipped
    }
    if (!order.stripeCheckoutSessionId) return skipped
    const settled =
      session.payment_status === "paid" || (session.payment_status === "no_payment_required" && order.total === 0)
    if (!settled || !["pending", "expired"].includes(order.status)) return skipped
    const intent = ref(session.payment_intent)
    const amounts = paymentAmounts(order.total, session)
    if (!amounts) {
      console.error("dessert.payment.mismatch", { orderId: id, eventId: event.id })
      if (intent && !order.stripePaymentIntentId) await save({ stripePaymentIntentId: intent }, "skipped")
      return { ...skipped, note: "amount or currency mismatch" }
    }
    const { total } = amounts
    if (!intent && total > 0) throw new Error("Missing dessert payment intent")
    const payment = {
      total,
      taxGst: taxes.gst,
      taxQst: taxes.qst,
      stripePaymentIntentId: intent,
      stripeInvoiceId: order.stripeInvoiceId ?? ref(session.invoice),
    }
    const now = new Date()
    if (order.status === "expired" || Date.parse(order.reservedUntil) <= +now) {
      const settings = await payload.findGlobal({ slug: "dessert-settings", req, depth: 0 })
      const booked = await counts(db, now, order)
      const n = booked[order.method]?.[order.date]?.[order.window.key] ?? 0
      if (settings.ordersPerWindow != null && n >= settings.ordersPerWindow) {
        if (!total) return save({ ...payment, status: "cancelled" })
        if (!intent) throw new Error("Missing dessert payment intent")
        const refund = await refundOversell(intent, total)
        if (refund.status === "failed" || refund.status === "canceled") throw new Error("Dessert refund failed")
        return save({ ...payment, status: "refunded", refunds: [refundRow(refund)] }, "refunded")
      }
    }
    return save({ ...payment, status: "paid" })
  }
}

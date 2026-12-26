"use server"

import { sql } from "@payloadcms/db-postgres/drizzle"
import { headers } from "next/headers"
import { z } from "zod"
import { errorIdentifiers } from "@/lib/log-error"
import { getPayload } from "@/lib/payload"
import { getStripeClient } from "@/lib/stripe"
import { withTransaction, type TxScope } from "@/lib/tx"
import { isStaff } from "@/modules/identity"
import { notifyRefund } from "./notify"

const collection = "dessert-orders"

async function lockedOrder({ db, tx: { req } }: TxScope, id: number) {
  await db.execute(sql`SELECT id FROM dessert_orders WHERE id=${id} FOR UPDATE`)
  return req.payload.findByID({ collection, id, req, depth: 0 })
}

async function refundBalance(intent: string, total: number) {
  const { refunds } = getStripeClient()
  // Reconcile Dashboard partials and a previous call whose local commit failed.
  const rows = []
  let balance = total
  let refundCount = 0
  for await (const r of refunds.list({ payment_intent: intent, limit: 100 })) {
    refundCount++
    if (r.status === "failed" || r.status === "canceled") continue
    if (r.status !== "pending" && r.status !== "succeeded") throw new Error("Refund needs review")
    balance -= r.amount
    rows.push(r)
  }
  if (balance > 0) {
    const refund = await refunds.create(
      { payment_intent: intent, amount: balance },
      { idempotencyKey: `dessert-cancel-${intent}-${balance}-${refundCount}` },
    )
    if (refund.status !== "pending" && refund.status !== "succeeded") throw new Error("Refund failed")
    rows.push(refund)
  }
  return rows.map(({ id, amount, created, reason }) => ({
    stripeRefundId: id, amount, reason, date: new Date(created * 1000).toISOString(),
  }))
}

export async function cancelDessertOrder(input: unknown) {
  const parsed = z.number().int().positive().safeParse(input)
  if (!parsed.success) return "invalid"
  const id = parsed.data
  try {
    const payload = await getPayload()
    const { user } = await payload.auth({ headers: await headers() })
    if (!isStaff(user)) return "forbidden"

    // Release capacity before Stripe. A cancelled, positive order is retriable.
    const result = await withTransaction(async (scope) => {
      const order = await lockedOrder(scope, id)
      if (order.status === "refunded") return "done"
      if (order.status === "cancelled") return order.total ? "refund" : "done"
      if (order.status !== "paid" && order.status !== "ready") return "invalid"
      const { req } = scope.tx
      await req.payload.update({ collection, id, req, data: { status: "cancelled" } })
      if (order.total) return "refund"
      await notifyRefund(scope.tx, order, "cancelled")
      return "done"
    })
    if (result !== "refund") return result

    // Serialize retries and charge.refunded so only one transition queues mail.
    return await withTransaction(async (scope) => {
      const order = await lockedOrder(scope, id)
      if (order.status === "refunded") return "done"
      if (order.status !== "cancelled" || !order.stripePaymentIntentId) return "invalid"
      const refunds = await refundBalance(order.stripePaymentIntentId, order.total)
      const { req } = scope.tx
      await req.payload.update({ collection, id, req, data: { status: "refunded", refunds } })
      await notifyRefund(scope.tx, order, "cancelled")
      return "done"
    })
  } catch (error) {
    console.error("dessert.cancel.failed", { orderId: id, ...errorIdentifiers(error) })
    return "retry"
  }
}

import type { TxContext } from "@/modules/_shared"
import { enqueueEmail } from "@/modules/notifications"
import type { DessertOrder } from "@/payload-types"

export async function notifyPaid(tx: TxContext, order: DessertOrder) {
  const { req } = tx
  const { notifyEmail, showHours } = await req.payload.findGlobal({ slug: "dessert-settings", req, depth: 0 })
  const { id, number, locale, method, date, window, deliveryFee, taxGst, taxQst, total } = order
  const data = {
    number: number ?? String(id), method, date, deliveryFee, taxGst, taxQst, total,
    lines: order.lines.map(({ name, flavour, size, quantity, unitPrice }) => ({
      name, flavour, size, quantity, unitPrice,
    })),
    window: showHours ? `${window.label} (${window.start}–${window.end})` : window.label,
    address: method === "pickup" ? order.pickupAddress ?? "" : [order.address, order.postalCode].filter(Boolean).join(", "),
  }
  await enqueueEmail({
    template: "dessert-order", locale, tx, to: order.email, data: { ...data, kind: "paid" },
    idempotencyKey: "dessert-paid-" + id,
  })
  // Settings can be cleared after checkout closes. Never redirect private details.
  if (notifyEmail) {
    await enqueueEmail({
      template: "dessert-order", locale, tx, to: notifyEmail,
      data: { ...data, kind: "owner", orderId: id, contact: [order.name, order.phone, order.email].join("\n") },
      idempotencyKey: "dessert-owner-" + id,
    })
  } else {
    console.error("dessert.owner.missing", { orderId: id })
  }
}

export function notifyRefund(
  tx: TxContext,
  order: DessertOrder,
  kind: "oversell" | "cancelled" | "refunded",
  amount = order.total,
) {
  const number = order.number ?? String(order.id)
  return enqueueEmail({
    template: "dessert-order", locale: order.locale, tx, to: order.email,
    data: kind === "refunded" ? { kind, number, total: order.total, amount } : { kind, number, total: order.total },
    idempotencyKey: "dessert-refund-" + order.id,
  })
}

/**
 * Rules for the Orders list and panel. Pure: no database, no clock.
 * Amounts are integers in cents (CAD).
 */
export const ORDER_FILTERS = ["all", "paid", "refunded"] as const
export type OrderFilter = (typeof ORDER_FILTERS)[number]

/** What the person sees. A partial refund has its own word, so it never reads as a full refund. */
export type OrderStatusWord = "pending" | "paid" | "refunded" | "partial" | "cancelled"

export type Refund = { amount: number; at: string }

/** Sum of the refunds that carry an amount. Bad values count as nothing. */
export function refundedTotal(refunds: readonly { amount?: number | null }[]): number {
  return refunds.reduce((sum, r) => (typeof r.amount === "number" && Number.isFinite(r.amount) && r.amount > 0 ? sum + r.amount : sum), 0)
}

/** What the studio keeps after refunds. Never below zero. */
export function keptAfterRefunds(total: number, refunds: readonly { amount?: number | null }[]): number {
  return Math.max(0, total - refundedTotal(refunds))
}

/** The status of an order in words. An unknown status reads as pending, never as paid. */
export function statusWordOf(status: string | null | undefined): OrderStatusWord {
  switch (status) {
    case "paid":
      return "paid"
    case "refunded":
      return "refunded"
    case "partially_refunded":
      return "partial"
    case "cancelled":
      return "cancelled"
    default:
      return "pending"
  }
}

/** The database condition of each filter. Refunded includes partial refunds. All has none. */
export function statusesOf(filter: OrderFilter): string[] | null {
  if (filter === "paid") return ["paid"]
  if (filter === "refunded") return ["refunded", "partially_refunded"]
  return null
}

/** The date an order was made: the payment date, or the creation date when it isn't paid. */
export function orderedAt(o: { paidAt?: string | null; createdAt: string }): string {
  return o.paidAt || o.createdAt
}

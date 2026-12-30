import type { SeatCancellationCap } from "@/modules/commerce"

export function upcoming(status: string | null | undefined, startsAt: string) {
  return status === "scheduled" && Date.parse(startsAt) > Date.now()
}

export type Preview = { seats: number; total: number; waiting: number }

// Several seats can share the same remaining order balance after an unlinked refund.
export function refundTotal(rows: (SeatCancellationCap & { order: number })[]) {
  const balances = new Map<number, number>()
  return rows.reduce((total, { order, orderRemaining, cap }) => {
    const balance = balances.get(order) ?? orderRemaining
    const amount = Math.min(balance, cap)
    balances.set(order, balance - amount)
    return total + amount
  }, 0)
}

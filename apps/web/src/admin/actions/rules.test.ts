import { expect, it } from "vitest"
import { refundTotal, upcoming } from "./rules"

it("limits the combined refund to each order's remaining balance", () => {
  const seat = { order: 1, cap: 5000, seatRemaining: 5000, orderRemaining: 6500 }
  expect(refundTotal([seat, seat, { ...seat, order: 2 }])).toBe(11500)
  expect(refundTotal([])).toBe(0)
})

it("only allows cancellation and email for future scheduled sessions", () => {
  const future = new Date(Date.now() + 86400000).toISOString()
  expect(upcoming("scheduled", future)).toBe(true)
  expect(upcoming("scheduled", new Date(0).toISOString())).toBe(false)
  for (const status of ["cancelled", "completed", null]) expect(upcoming(status, future)).toBe(false)
})

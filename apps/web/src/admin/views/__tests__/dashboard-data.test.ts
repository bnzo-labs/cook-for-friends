import { describe, it, expect } from "vitest"
import { computeNetRevenue } from "../dashboard-data"

describe("computeNetRevenue", () => {
  const makeOrder = (
    total: number,
    paidAt: string,
    refunds: Array<{ amount: number }> = [],
    status = "paid",
  ) => ({ total, paidAt, refunds, status })

  const thisWeekDate = new Date()
  const since = new Date(thisWeekDate)
  since.setDate(thisWeekDate.getDate() - 3)
  const until = new Date(thisWeekDate)
  until.setDate(thisWeekDate.getDate() + 1)

  const inRange = new Date()
  inRange.setDate(inRange.getDate() - 1)

  const outOfRange = new Date()
  outOfRange.setDate(outOfRange.getDate() - 10)

  it("sums paid orders within range", () => {
    const orders = [
      makeOrder(10000, inRange.toISOString()),
      makeOrder(5000, inRange.toISOString()),
    ]
    const { total, count } = computeNetRevenue(orders, since, until)
    expect(total).toBe(15000)
    expect(count).toBe(2)
  })

  it("excludes orders outside date range", () => {
    const orders = [
      makeOrder(10000, inRange.toISOString()),
      makeOrder(9999, outOfRange.toISOString()),
    ]
    const { total, count } = computeNetRevenue(orders, since, until)
    expect(total).toBe(10000)
    expect(count).toBe(1)
  })

  it("subtracts refunds from net revenue", () => {
    const orders = [
      makeOrder(10000, inRange.toISOString(), [{ amount: 2000 }], "partially_refunded"),
    ]
    const { total } = computeNetRevenue(orders, since, until)
    expect(total).toBe(8000)
  })

  it("excludes pending / cancelled orders", () => {
    const orders = [
      makeOrder(5000, inRange.toISOString(), [], "pending"),
      makeOrder(5000, inRange.toISOString(), [], "cancelled"),
      makeOrder(5000, inRange.toISOString(), [], "paid"),
    ]
    const { total, count } = computeNetRevenue(orders, since, until)
    expect(total).toBe(5000)
    expect(count).toBe(1)
  })

  it("handles orders with no paidAt", () => {
    const orders = [{ total: 5000, paidAt: null, refunds: [], status: "paid" }]
    const { total, count } = computeNetRevenue(orders, since, until)
    expect(total).toBe(0)
    expect(count).toBe(0)
  })

  it("returns zero for empty list", () => {
    const { total, count } = computeNetRevenue([], since, until)
    expect(total).toBe(0)
    expect(count).toBe(0)
  })
})

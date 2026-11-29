import { describe, it, expect } from "vitest"
import {
  computeFillStats,
  computeNetRevenue,
} from "../dashboard-data"

describe("computeFillStats", () => {
  it("returns 0 for zero capacity", () => {
    const result = computeFillStats(5, 0)
    expect(result.fillPercent).toBe(0)
    expect(result.isSoldOut).toBe(false)
    expect(result.isLowFill).toBe(false)
  })

  it("detects sold out when confirmed >= capacity", () => {
    expect(computeFillStats(10, 10).isSoldOut).toBe(true)
    expect(computeFillStats(11, 10).isSoldOut).toBe(true)
  })

  it("is not sold out when confirmed < capacity", () => {
    expect(computeFillStats(9, 10).isSoldOut).toBe(false)
  })

  it("flags low fill below 50% threshold", () => {
    // 4/10 = 40% < 50%
    const { isLowFill, isSoldOut } = computeFillStats(4, 10)
    expect(isLowFill).toBe(true)
    expect(isSoldOut).toBe(false)
  })

  it("does not flag low fill at exactly 50%", () => {
    // 5/10 = 50% — not flagged
    expect(computeFillStats(5, 10).isLowFill).toBe(false)
  })

  it("does not flag low fill when sold out", () => {
    expect(computeFillStats(10, 10).isLowFill).toBe(false)
  })

  it("computes fill percent correctly", () => {
    expect(computeFillStats(7, 10).fillPercent).toBe(70)
    expect(computeFillStats(1, 3).fillPercent).toBe(33)
    expect(computeFillStats(0, 10).fillPercent).toBe(0)
    expect(computeFillStats(10, 10).fillPercent).toBe(100)
  })
})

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

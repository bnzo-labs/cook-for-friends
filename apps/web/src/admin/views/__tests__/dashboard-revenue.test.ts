import { describe, expect, it, vi } from "vitest"
import { fetchRevenueStats } from "../dashboard-data"

const now = new Date(2026, 4, 20, 12)
const current = new Date(2026, 4, 19).toISOString()
const classes = [
  { status: "paid", total: 500, paidAt: current },
  { status: "paid", total: 200, paidAt: new Date(2026, 4, 12).toISOString() },
  { status: "paid", total: 300, paidAt: new Date(2026, 3, 25).toISOString() },
]
const baseline = {
  weekTotal: 500, weekOrders: 1, monthTotal: 700, monthOrders: 2,
  prevWeekTotal: 200, prevMonthTotal: 300,
}

function source(desserts: object[] | Error) {
  const find = vi.fn(async ({ collection }: { collection: string }) => {
    if (collection === "orders") return { docs: classes }
    if (desserts instanceof Error) throw desserts
    return { docs: desserts }
  })
  return { find: find as unknown as Parameters<typeof fetchRevenueStats>[0]["find"] }
}

describe("dashboard revenue", () => {
  it.each(["paid", "ready", "completed"])("adds net %s desserts by checkout month", async status => {
    const payload = source([{
      status, total: 1000, refunds: [{ amount: 100 }, { amount: 50 }],
      createdAt: current, date: "2026-06-02", updatedAt: "2026-06-02T12:00:00Z",
    }])
    expect(await fetchRevenueStats(payload, true, now)).toEqual({
      ...baseline, classesOnly: false, weekTotal: 1350, monthTotal: 1550, weekOrders: 2, monthOrders: 3,
    })
  })

  it.each(["pending", "expired", "cancelled", "refunded"])("excludes %s desserts", async status => {
    const payload = source([{ status, total: 1000, createdAt: current }])
    expect(await fetchRevenueStats(payload, true, now)).toEqual({ ...baseline, classesOnly: false })
  })

  it("includes both previous periods and requests the full date range without a row cap", async () => {
    const payload = source([
      { status: "ready", total: 100, createdAt: new Date(2026, 4, 11).toISOString() },
      { status: "completed", total: 400, createdAt: new Date(2026, 3, 1).toISOString() },
    ])
    expect(await fetchRevenueStats(payload, true, now)).toEqual({
      ...baseline, classesOnly: false, monthTotal: 800, monthOrders: 3, prevWeekTotal: 300, prevMonthTotal: 700,
    })
    const query = vi.mocked(payload.find).mock.calls[1]?.[0]
    expect(query).toMatchObject({
      collection: "dessert-orders", pagination: false,
      where: {
        status: { in: ["paid", "ready", "completed"] },
        createdAt: { greater_than_equal: new Date(2026, 3, 1).toISOString(), less_than_equal: now.toISOString() },
      },
    })
    expect(query?.limit).toBeUndefined()
  })

  it("keeps class figures when there are no desserts", async () => {
    expect(await fetchRevenueStats(source([]), true, now)).toEqual({ ...baseline, classesOnly: false })
  })

  it("marks the class figures as partial if dessert loading fails", async () => {
    expect(await fetchRevenueStats(source(new Error()), true, now)).toEqual({ ...baseline, classesOnly: true })
  })

  it("skips the dessert query for non-staff", async () => {
    const payload = source([])
    expect(await fetchRevenueStats(payload, false, now)).toEqual({ ...baseline, classesOnly: true })
    expect(payload.find).toHaveBeenCalledTimes(1)
  })
})

import { describe, expect, it, vi } from "vitest"
import { fetchRevenueStats } from "../dashboard-data"

const now = new Date("2026-05-20T16:00:00Z")
const current = "2026-05-19T04:00:00.000Z"
const classes = [
  { status: "paid", total: 500, paidAt: current },
  { status: "paid", total: 200, paidAt: "2026-05-12T04:00:00.000Z" },
  { status: "paid", total: 300, paidAt: "2026-04-25T04:00:00.000Z" },
]
const baseline = {
  weekTotal: 500, weekOrders: 1, monthTotal: 700, monthOrders: 2,
  prevWeekTotal: 200, prevMonthTotal: 300,
}

function source(desserts: object[] | Error, classOrders = classes) {
  const find = vi.fn(async ({ collection }: { collection: string }) => {
    if (collection === "orders") return { docs: classOrders }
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
      { status: "ready", total: 100, createdAt: "2026-05-11T04:00:00.000Z" },
      { status: "completed", total: 400, createdAt: "2026-04-01T04:00:00.000Z" },
    ])
    expect(await fetchRevenueStats(payload, true, now)).toEqual({
      ...baseline, classesOnly: false, monthTotal: 800, monthOrders: 3, prevWeekTotal: 300, prevMonthTotal: 700,
    })
    const query = vi.mocked(payload.find).mock.calls[1]?.[0]
    expect(query).toMatchObject({
      collection: "dessert-orders", pagination: false,
      where: {
        status: { in: ["paid", "ready", "completed"] },
        createdAt: { greater_than_equal: "2026-04-01T04:00:00.000Z", less_than_equal: now.toISOString() },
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

describe("Montréal revenue periods", () => {
  it.each([
    ["2026-01-01T04:30:00Z", "2026-01-01T05:30:00Z", "2025-12-01T05:00:00.000Z"],
    ["2026-07-01T03:30:00Z", "2026-07-01T04:30:00Z", "2026-06-01T04:00:00.000Z"],
  ])("splits class and dessert sales at month end after %s", async (before, after, start) => {
    const payload = source([
      { status: "paid", total: 1, createdAt: before },
      { status: "paid", total: 2, createdAt: after },
    ], [
      { status: "paid", total: 10, paidAt: before },
      { status: "paid", total: 20, paidAt: after },
    ])
    expect(await fetchRevenueStats(payload, true, new Date(after))).toMatchObject({
      prevMonthTotal: 11, monthTotal: 22, monthOrders: 2,
    })
    expect(vi.mocked(payload.find).mock.calls[1]?.[0]).toMatchObject({
      where: { createdAt: { greater_than_equal: start } },
    })
  })

  it("keeps Saturday evening in the week that began the preceding Sunday", async () => {
    const payload = source([], [
      { status: "paid", total: 1, paidAt: "2026-03-08T04:59:59.999Z" },
      { status: "paid", total: 2, paidAt: "2026-03-08T05:00:00Z" },
    ])
    expect(await fetchRevenueStats(payload, true, new Date("2026-03-15T03:30:00Z")))
      .toMatchObject({ prevWeekTotal: 1, weekTotal: 2 })
  })

  it.each([
    ["Week", "2026-03-08T05:00:00Z", "2026-03-15T04:00:00Z"],
    ["Week", "2026-11-01T04:00:00Z", "2026-11-08T05:00:00Z"],
    ["Month", "2026-03-01T05:00:00Z", "2026-04-01T04:00:00Z"],
    ["Month", "2026-11-01T04:00:00Z", "2026-12-01T05:00:00Z"],
  ])("uses both midnight offsets for the %s beginning %s", async (period, start, end) => {
    const first = Date.parse(start)
    const next = Date.parse(end)
    const orders = [first - 1, first, next - 1, next, next + 1].map((time, i) => ({
      status: "paid", total: 2 ** i, paidAt: new Date(time).toISOString(),
    }))
    expect(await fetchRevenueStats(source([], orders), true, new Date(next))).toMatchObject({
      [`prev${period}Total`]: 6,
      [`${period.toLowerCase()}Total`]: 8,
    })
  })
})

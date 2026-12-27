import type { PayloadRequest } from "payload"
import { expect, it, vi } from "vitest"
import { countByDay, getUpcomingDessertOrders, loadUpcomingDays } from "./upcoming"

const order = { id: 1, number: "D1", name: "Ana", date: "2027-02-01", method: "pickup", total: 500, status: "paid",
  window: { key: "a", label: "AM", start: "09:00", end: "12:00" }, email: "private@example.org" }

it("lists the next five paid and ready orders from today in Montréal, nearest first", async () => {
  const find = vi.fn().mockResolvedValue({ docs: [order] })
  // 03:00 UTC is still the evening before in Montréal.
  const rows = await getUpcomingDessertOrders({ find }, new Date("2027-02-01T03:00:00Z"))
  expect(find).toHaveBeenCalledWith(expect.objectContaining({
    collection: "dessert-orders", limit: 5, sort: ["date", "window.start", "number"],
    where: { and: [{ date: { greater_than_equal: "2027-01-31" } }, { status: { in: ["paid", "ready"] } }] },
  }))
  expect(rows).toEqual([{ id: 1, number: "D1", name: "Ana", date: "2027-02-01", method: "pickup", total: 500,
    status: "paid", window: { label: "AM", start: "09:00", end: "12:00" } }])
})

it("counts orders per day, in date order, up to five days", () => {
  const dates = ["2027-02-09", "2027-02-03", "2027-02-03", "2027-02-04", "2027-02-05", "2027-02-06", "2027-02-07"]
  const days = countByDay(dates.map(date => ({ date })))
  expect(days).toEqual([
    { date: "2027-02-03", count: 2 }, { date: "2027-02-04", count: 1 }, { date: "2027-02-05", count: 1 },
    { date: "2027-02-06", count: 1 }, { date: "2027-02-07", count: 1 },
  ])
  expect(countByDay([])).toEqual([])
})

it("loads days after the shown day, paid and ready only, with collection access", async () => {
  const find = vi.fn().mockResolvedValue({ docs: [{ date: "2027-02-03" }, { date: "2027-02-03" }] })
  const req = { user: { id: 1, collection: "users", role: "staff" }, payload: { find } } as unknown as PayloadRequest
  expect(await loadUpcomingDays(req, "2027-02-01")).toEqual([{ date: "2027-02-03", count: 2 }])
  expect(find).toHaveBeenCalledWith(expect.objectContaining({
    req, overrideAccess: false,
    where: { and: [{ date: { greater_than: "2027-02-01" } }, { status: { in: ["paid", "ready"] } }] },
  }))
})

it.each([null, { id: 1, collection: "customers", role: "admin" }])("refuses %j before querying", async user => {
  const find = vi.fn()
  expect(await loadUpcomingDays({ user, payload: { find } } as unknown as PayloadRequest, "2027-02-01")).toEqual([])
  expect(find).not.toHaveBeenCalled()
})

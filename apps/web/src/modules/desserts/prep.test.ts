import type { PayloadRequest } from "payload"
import { expect, it, vi } from "vitest"
import type { DessertOrder } from "@/payload-types"
import { loadPrep, prepDate, prepGroups, shiftDate } from "./prep"
import { dollars } from "./Money"

const line = { dessertId: 1, variantId: "a", name: "Cake", flavour: "Pear", quantity: 2, unitPrice: 325 }
const window = { start: "13:00", end: "14:00", key: "pm", label: "PM" }
const order = (status: DessertOrder["status"]) => ({ status, lines: [line], window })

it("adds translated snapshots by dessert and variant without changing sold lines", () => {
  const { summary } = prepGroups([order("paid"), { ...order("ready"), lines: [
    { ...line, name: "Gâteau", flavour: "Poire", quantity: 3 },
    { ...line, variantId: "b" }, { ...line, dessertId: 2 },
  ] }])
  expect(summary.map(item => item.quantity)).toEqual([5, 2, 2])
  expect(line.quantity).toBe(2)
})

it("keeps completed orders in time order and counts only paid and ready", () => {
  const { windows, summary } = prepGroups([
    order("pending"), order("paid"), order("ready"), order("expired"), order("cancelled"), order("refunded"),
    { ...order("completed"), window: { ...window, start: "09:00" } },
  ])
  expect(windows.map(([, orders]) => orders.map(o => o.status))).toEqual([["completed"], ["paid", "ready"]])
  expect(summary[0]?.quantity).toBe(4)
})

it("changes days at Montréal midnight in winter and summer", () => {
  for (const midnight of ["2027-01-01T05:00Z", "2027-07-01T04:00Z"]) {
    const day = midnight.slice(0, 10)
    expect(prepDate(undefined, new Date(midnight))).toBe(day)
    expect(prepDate("2027-02-30", new Date(Date.parse(midnight) - 1))).toBe(shiftDate(day, -1))
  }
  expect(shiftDate("2027-03-14", 1)).toBe("2027-03-15")
})

it.each([null, { id: 1, collection: "customers", role: "admin" }])("refuses %j before querying orders", async user => {
  const find = vi.fn()
  expect(await loadPrep({ user, payload: { find } } as unknown as PayloadRequest)).toBeNull()
  expect(find).not.toHaveBeenCalled()
})

it("shows cents as Canadian dollars", () => {
  expect(dollars(325, "en")).toBe("$3.25")
  expect(dollars(0, "fr")).toContain("0,00")
})

it.each(["staff", "admin"])("loads the chosen date with collection access as %s", async role => {
  const find = vi.fn().mockResolvedValue({ docs: [] })
  const req = {
    user: { id: 1, collection: "users", role },
    query: { date: "2027-02-01" },
    payload: { find },
  } as unknown as PayloadRequest
  expect(await loadPrep(req)).toEqual({ day: "2027-02-01", windows: [], summary: [] })
  expect(find).toHaveBeenCalledWith(expect.objectContaining({
    req, overrideAccess: false, pagination: false,
    where: { and: [{ date: { equals: "2027-02-01" } }, { status: { in: ["paid", "ready", "completed"] } }] },
  }))
})

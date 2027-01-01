import { expect, it } from "vitest"
import { blank, instant, validate } from "./rules"
import { fetchRevenueStats } from "../views/dashboard-data"

it.each([
  ["2027-01-15", "23:30"], ["2027-07-15", "22:30"],
  ["2027-03-14", "22:30"], ["2027-11-07", "23:30"],
])("interprets evening times in Montréal on %s", (day, utc) => {
  expect(instant(day, "18:30")).toBe(day + "T" + utc + ":00.000Z")
})

it("rejects the spring gap and uses the earlier repeated hour in autumn", () => {
  expect(instant("2027-03-14", "02:30")).toBeNull()
  expect(instant("2027-11-07", "01:30")).toBe("2027-11-07T05:30:00.000Z")
})

it("checks each field against the Montréal date and start instant", () => {
  const now = new Date("2027-01-16T00:00Z")
  const draft = { ...blank, date: "2027-01-15", start: "19:30", end: "21:30", course: "1", capacity: "6" }
  expect(validate(draft, "en", now).errors).toEqual({})
  for (const [key, value] of [
    ["date", "2027-01-14"], ["date", "2027-02-29"], ["start", "18:00"], ["start", "26:00"],
    ["end", "19:30"], ["end", "18:30"], ["capacity", "0"], ["capacity", "2.1"], ["mapsUrl", "invalid"],
  ] as const) {
    expect(validate({ ...draft, [key]: value }, "es", now).errors[key]).toBeTruthy()
  }
  expect(Object.keys(validate(blank, "en", now).errors)).toEqual(["course", "date", "start", "end", "capacity"])
})

it("accepts an empty or known level and refuses another", () => {
  const now = new Date("2027-01-16T00:00Z")
  const draft = { ...blank, date: "2027-01-15", start: "19:30", end: "21:30", course: "1", capacity: "6" }
  expect(validate({ ...draft, level: "advanced", notes: "x" }, "en", now).errors).toEqual({})
  expect(validate({ ...draft, level: "expert" }, "en", now).errors.level).toBeTruthy()
})

it("counts every paid order beyond 500 and subtracts partial refunds", async () => {
  const paidAt = "2027-01-15T16:00Z"
  const orders = Array.from({ length: 620 }, () => ({ status: "paid", paidAt, total: 100 }))
  const find = async ({ limit, pagination }: { limit?: number; pagination?: boolean }) => {
    expect(pagination).toBe(false)
    return { docs: [...orders, { status: "partially_refunded", paidAt, total: 100, refunds: [{ amount: 30 }] }].slice(0, limit) }
  }
  const stats = await fetchRevenueStats({ find } as unknown as Parameters<typeof fetchRevenueStats>[0], false, new Date(paidAt))
  expect(stats).toMatchObject({ weekOrders: 621, monthOrders: 621, weekTotal: 62070, monthTotal: 62070 })
})

it.each(["en", "es"] as const)("distinguishes missing dates and times from invalid ones in %s", lang => {
  const missing = validate(blank, lang).errors
  const invalid = validate({ ...blank, date: "2027-02-29", start: "25:00", end: "26:00" }, lang).errors
  for (const field of ["date", "start", "end"] as const) {
    expect(missing[field]).toBeTruthy()
    expect(invalid[field]).toBeTruthy()
    expect(missing[field]).not.toBe(invalid[field])
  }
})

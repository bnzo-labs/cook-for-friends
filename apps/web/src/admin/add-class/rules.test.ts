import { expect, it } from "vitest"
import { blank, instant, parseDay, parseTime, timeSlots, validate } from "./rules"
import { fetchRevenueStats } from "../views/dashboard-data"

it.each([
  ["18:30", "18:30"], ["1830", "18:30"], ["6:30 PM", "18:30"], ["6:30pm", "18:30"], ["6:30 p. m.", "18:30"],
  ["6:30 p.m.", "18:30"], ["6:30 p. m.", "18:30"], ["6:30 P.M.", "18:30"], ["6 pm", "18:00"],
  ["12:00 a.m.", "00:00"], ["12:15 pm", "12:15"], ["12:00 AM", "00:00"], ["9:05", "09:05"], ["0:00", "00:00"], ["23:59", "23:59"],
  ["  7:00 a. m. ", "07:00"], ["6:30 a.m.", "06:30"],
])("reads %j as %s", (text, time) => {
  expect(parseTime(text)).toBe(time)
})

it.each(["", "7:4", "7:", "18", "183", "24:00", "13:00 pm", "0:30 am", "6:60", "6:30 xm", "abc", "6:30 p", "18:30 pm"])("does not read %j as a time", text => {
  expect(parseTime(text)).toBeNull()
})

it("lists every 30 minutes and, for an end, only the times after the start", () => {
  expect(timeSlots()).toHaveLength(48)
  expect(timeSlots(30, "18:15")[0]).toBe("18:30")
  expect(timeSlots(30, "18:30")[0]).toBe("19:00")
  expect(timeSlots(30, "23:30")).toEqual([])
  expect(timeSlots(30, "7:4")).toHaveLength(48)
})

it("reads only a real YYYY-MM-DD as a day", () => {
  expect(parseDay(" 2027-01-27 ")).toBe("2027-01-27")
  for (const text of ["2027-02-29", "2027-1-27", "Wed Jan 27, 2027", ""]) expect(parseDay(text)).toBeNull()
})

it("refuses a time that is typed but not valid yet", () => {
  const now = new Date("2027-01-16T00:00Z")
  const draft = { ...blank, date: "2027-01-20", start: "7:4", end: "21:30", course: "1", capacity: "6" }
  expect(validate(draft, "en", now).errors.start).toBeTruthy()
  expect(validate({ ...draft, start: "19:00", date: "2027-2-3" }, "es", now).errors.date).toBeTruthy()
})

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

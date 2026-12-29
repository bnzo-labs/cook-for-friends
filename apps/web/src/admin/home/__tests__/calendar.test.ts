import { describe, expect, it, vi } from "vitest"

import { fetchCalendarClasses, groupByDay, type Finder } from "../calendar-data"
import { addDays, dayKeyOf, mondayOf, resolveWeeks, startOfDay } from "../week"

describe("resolveWeeks", () => {
  const now = new Date("2026-12-29T15:00:00Z") // Tuesday in Montréal

  it("starts on the Monday of the current week and shows 14 days", () => {
    const w = resolveWeeks(undefined, now)
    expect(w.start).toBe("2026-12-28")
    expect(w.days).toHaveLength(14)
    expect(w.days[0]).toBe("2026-12-28")
    expect(w.days[13]).toBe("2027-01-10")
    expect(w.today).toBe("2026-12-29")
    expect(w.isCurrent).toBe(true)
  })

  it("uses Montréal's day, not UTC's, when the two differ", () => {
    // Sunday 11:30 pm in Montréal is already Monday in UTC.
    const w = resolveWeeks(undefined, new Date("2027-01-04T04:30:00Z"))
    expect(w.today).toBe("2027-01-03")
    expect(w.start).toBe("2026-12-28")
  })

  it("accepts a valid week and snaps it to Monday", () => {
    const w = resolveWeeks("2027-01-06", now)
    expect(w.start).toBe("2027-01-04")
    expect(w.isCurrent).toBe(false)
    expect(w.prev).toBe("2026-12-28")
    expect(w.next).toBe("2027-01-11")
  })

  it.each(["", "abc", "2027-13-01", "2027-02-30", "2027-1-1", ["x"], undefined])("falls back to the current week for %j", (bad) => {
    expect(resolveWeeks(bad as string, now).start).toBe("2026-12-28")
  })

  it("sets the query range at Montréal midnight", () => {
    const w = resolveWeeks(undefined, now)
    expect(w.from.toISOString()).toBe("2026-12-28T05:00:00.000Z")
    expect(w.to.toISOString()).toBe("2027-01-11T05:00:00.000Z")
  })
})

describe("day arithmetic", () => {
  it("finds Mondays and adds days across month and year ends", () => {
    expect(mondayOf("2027-01-03")).toBe("2026-12-28") // Sunday
    expect(mondayOf("2026-12-28")).toBe("2026-12-28")
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02")
  })
})

describe("a class at 11:30 pm Montréal time lands on its own day", () => {
  const cases: [string, string, string][] = [
    ["winter", "2027-01-16T04:30:00Z", "2027-01-15"],
    ["summer", "2026-07-16T03:30:00Z", "2026-07-15"],
    ["Saturday before spring clock change", "2027-03-14T04:30:00Z", "2027-03-13"],
    ["Sunday of the spring clock change", "2027-03-15T03:30:00Z", "2027-03-14"],
    ["Saturday before fall clock change", "2027-11-07T03:30:00Z", "2027-11-06"],
    ["Sunday of the fall clock change", "2027-11-08T04:30:00Z", "2027-11-07"],
  ]
  it.each(cases)("%s", (_name, utc, day) => {
    expect(dayKeyOf(utc)).toBe(day)
  })

  it.each([
    ["spring", "2027-03-08", "2027-03-14", "2027-03-14T05:00:00.000Z", "2027-03-22T04:00:00.000Z"],
    ["fall", "2027-11-01", "2027-11-07", "2027-11-07T04:00:00.000Z", "2027-11-15T05:00:00.000Z"],
  ])("the %s clock-change week keeps every class inside its range", (_name, monday, changeDay, changeStart, rangeEnd) => {
    const w = resolveWeeks(monday, new Date(`${monday}T12:00:00Z`))
    expect(startOfDay(changeDay).toISOString()).toBe(changeStart)
    expect(w.to.toISOString()).toBe(rangeEnd)
    // The last minute of the last day is still in range, one minute later is not.
    expect(new Date(w.to.getTime() - 60_000).getTime()).toBeLessThan(w.to.getTime())
    expect(dayKeyOf(new Date(w.to.getTime() - 60_000))).toBe(w.days[13])
    expect(dayKeyOf(w.to)).toBe(addDays(w.days[13] as string, 1))
    expect(dayKeyOf(w.from)).toBe(monday)
  })
})

describe("fetchCalendarClasses", () => {
  const session = (id: number, startsAt: string, extra = {}) => ({
    id, startsAt, capacity: 8, status: "scheduled", course: { title: `Course ${id}` }, ...extra,
  })

  it("reads all classes with two queries and counts confirmed seats only", async () => {
    const find = vi.fn(async ({ collection }: { collection: string }) => {
      if (collection === "sessions") {
        return { docs: [session(1, "2027-01-16T04:30:00Z"), session(2, "2027-01-16T15:00:00Z", { status: "cancelled" }), session(3, "2027-01-20T23:00:00Z")] }
      }
      return { docs: [{ session: 1 }, { session: 1 }, { session: { id: 2 } }] }
    })
    const w = resolveWeeks("2027-01-11", new Date("2027-01-12T12:00:00Z"))
    const classes = await fetchCalendarClasses({ find } as unknown as Finder, w, "es")

    expect(find).toHaveBeenCalledTimes(2)
    const seatsQuery = find.mock.calls[1]?.[0] as unknown as { where: { and: object[] } }
    expect(seatsQuery.where.and).toContainEqual({ status: { equals: "confirmed" } })
    expect(classes.map((c) => [c.id, c.day, c.confirmed, c.cancelled])).toEqual([
      [1, "2027-01-15", 2, false],
      [2, "2027-01-16", 1, true],
      [3, "2027-01-20", 0, false],
    ])
    expect(groupByDay(classes).get("2027-01-16")).toHaveLength(1)
  })

  it("asks for the content language that matches the admin language", async () => {
    const find = vi.fn(async () => ({ docs: [] }))
    const w = resolveWeeks(undefined, new Date("2027-01-12T12:00:00Z"))
    await fetchCalendarClasses({ find } as unknown as Finder, w, "en")
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ locale: "en", fallbackLocale: "fr" }))
    find.mockClear()
    await fetchCalendarClasses({ find } as unknown as Finder, w, "es")
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ locale: "fr", fallbackLocale: "en" }))
    // No class in range: no second query.
    expect(find).toHaveBeenCalledTimes(1)
  })
})

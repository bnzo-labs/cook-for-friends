import { describe, expect, it } from "vitest"

import { filterUpcoming, isSlow, isUpcoming, statusOf, ticksOf, toClassRow, upcomingFrom, type ClassRow } from "../class-rules"
import { listHref, pagingOf, PAGE_SIZE, parseFilter, parsePage, slicePage } from "../list-params"

const NOW = new Date("2026-12-29T15:00:00Z")
const row = (id: number, startsAt: string, confirmed: number, capacity: number, waiting = 0, cancelled = false): ClassRow =>
  toClassRow({ id, startsAt, capacity, cancelled, courseTitle: `C${id}` }, confirmed, waiting, NOW)

describe("isSlow", () => {
  it("is true only below half", () => {
    expect(isSlow(3, 8)).toBe(true)
    expect(isSlow(4, 8)).toBe(false)
    expect(isSlow(0, 8)).toBe(true)
    expect(isSlow(0, 0)).toBe(false)
    expect(isSlow(2, 5)).toBe(true)
    expect(isSlow(3, 5)).toBe(false)
  })
})

describe("upcoming vs past around midnight in Montréal", () => {
  // Winter: Montréal is UTC-5, so midnight Dec 29 there is 05:00Z.
  it("keeps today's earlier classes upcoming until midnight in Montréal", () => {
    const now = new Date("2026-12-29T23:30:00Z")
    expect(upcomingFrom(now).toISOString()).toBe("2026-12-29T05:00:00.000Z")
    expect(isUpcoming("2026-12-29T14:00:00Z", now)).toBe(true)
    expect(isUpcoming("2026-12-29T04:59:00Z", now)).toBe(false)
  })
  it("switches at Montréal midnight, not UTC midnight", () => {
    const before = new Date("2026-12-30T04:59:00Z") // 11:59 pm Dec 29 in Montréal
    const after = new Date("2026-12-30T05:01:00Z") // 12:01 am Dec 30
    expect(isUpcoming("2026-12-29T20:00:00Z", before)).toBe(true)
    expect(isUpcoming("2026-12-29T20:00:00Z", after)).toBe(false)
  })
  it("follows daylight saving: in July midnight is 04:00Z", () => {
    expect(upcomingFrom(new Date("2027-07-10T12:00:00Z")).toISOString()).toBe("2027-07-10T04:00:00.000Z")
  })
  it("shows the Montréal day for a late class that is the next day in UTC", () => {
    expect(row(1, "2026-12-30T03:30:00Z", 0, 8).day).toBe("2026-12-29")
  })
})

describe("statusOf", () => {
  const base = { cancelled: false, startsAt: "2027-01-05T15:00:00Z", confirmed: 5, capacity: 8 }
  it("covers each state", () => {
    expect(statusOf({ ...base, cancelled: true }, NOW)).toBe("cancelled")
    expect(statusOf({ ...base, startsAt: "2026-12-01T15:00:00Z" }, NOW)).toBe("completed")
    expect(statusOf({ ...base, completed: true }, NOW)).toBe("completed")
    expect(statusOf({ ...base, confirmed: 8 }, NOW)).toBe("full")
    expect(statusOf({ ...base, confirmed: 3 }, NOW)).toBe("slow")
    expect(statusOf(base, NOW)).toBe("open")
  })
})

describe("filterUpcoming", () => {
  const rows = [
    row(3, "2027-01-09T15:00:00Z", 2, 8, 1),
    row(1, "2027-01-02T15:00:00Z", 5, 8),
    row(2, "2027-01-05T15:00:00Z", 1, 8, 0, true),
    row(4, "2027-01-03T15:00:00Z", 3, 8),
  ]
  it("sorts soonest first and drops cancelled", () => {
    expect(filterUpcoming(rows, "upcoming").map((r) => r.id)).toEqual([1, 4, 3])
  })
  it("slow keeps classes below half", () => {
    expect(filterUpcoming(rows, "slow").map((r) => r.id)).toEqual([4, 3])
  })
  it("waiting keeps classes with people waiting", () => {
    expect(filterUpcoming(rows, "waiting").map((r) => r.id)).toEqual([3])
  })
})

describe("ticksOf", () => {
  it("never fills past capacity", () => {
    expect(ticksOf(12, 8)).toEqual({ total: 8, filled: 8 })
    expect(ticksOf(3, 8)).toEqual({ total: 8, filled: 3 })
    expect(ticksOf(0, 0)).toEqual({ total: 0, filled: 0 })
  })
})

describe("url state", () => {
  it("falls back to the first filter", () => {
    expect(parseFilter("nope", ["a", "b"] as const)).toBe("a")
    expect(parseFilter(["b", "a"], ["a", "b"] as const)).toBe("b")
    expect(parseFilter(undefined, ["a", "b"] as const)).toBe("a")
  })
  it("parses pages", () => {
    expect(parsePage("3")).toBe(3)
    for (const bad of ["0", "-1", "abc", "1.5", "", undefined, "99999999"]) expect(parsePage(bad)).toBe(1)
  })
  it("pages 50 rows and clamps", () => {
    expect(PAGE_SIZE).toBe(50)
    expect(pagingOf(0, 1)).toMatchObject({ page: 1, pages: 1, from: 0, to: 0 })
    expect(pagingOf(120, 2)).toMatchObject({ page: 2, pages: 3, from: 51, to: 100 })
    expect(pagingOf(120, 9).page).toBe(3)
    const all = Array.from({ length: 120 }, (_, i) => i)
    expect(slicePage(all, pagingOf(120, 3))).toHaveLength(20)
  })
  it("keeps defaults out of the link", () => {
    expect(listHref("/admin/collections/sessions", { filter: "upcoming", page: 1, openId: null }, "upcoming")).toBe("/admin/collections/sessions")
    expect(listHref("/x", { filter: "past", page: 2, openId: 7 }, "upcoming")).toBe("/x?filter=past&page=2&class=7")
    expect(listHref("/x", { filter: "paid", page: 1, openId: 7 }, "all", "order")).toBe("/x?filter=paid&order=7")
  })
})

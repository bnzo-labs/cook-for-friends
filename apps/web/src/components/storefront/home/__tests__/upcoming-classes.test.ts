import { describe, expect, it } from "vitest"
import type { SessionSummary } from "@/modules/catalog"
import {
  HOME_CLASS_LIMIT,
  buildClassRows,
  pickUpcomingSessions,
  studioDayKey,
  type CourseWithSessions,
} from "../upcoming-classes"

const NOW = new Date("2026-12-29T15:00:00Z")

let nextId = 1
const session = (startsAt: string, over: Partial<SessionSummary> = {}): SessionSummary => ({
  id: nextId++,
  startsAt,
  endsAt: new Date(new Date(startsAt).getTime() + 3 * 3600_000).toISOString(),
  location: { name: null, city: null, mapsUrl: null } as SessionSummary["location"],
  level: null,
  capacity: 10,
  status: "scheduled",
  ...over,
})

const course = (
  slug: string,
  sessions: SessionSummary[],
  over: Partial<CourseWithSessions["course"]> = {},
): CourseWithSessions => ({
  course: {
    id: slug,
    slug,
    title: slug.toUpperCase(),
    price: { amount: 6500, currency: "cad" },
    format: "in_person",
    ...over,
  },
  sessions,
})

describe("pickUpcomingSessions", () => {
  it("orders sessions of all courses by start time", () => {
    const a = course("a", [session("2027-01-10T23:00:00Z"), session("2027-01-05T23:00:00Z")])
    const b = course("b", [session("2027-01-07T23:00:00Z")])
    const { shown, total } = pickUpcomingSessions([a, b], NOW)
    expect(shown.map((s) => s.courseSlug)).toEqual(["a", "b", "a"])
    expect(total).toBe(3)
  })

  it("breaks ties on the same start by course title", () => {
    const iso = "2027-01-05T23:00:00Z"
    const { shown } = pickUpcomingSessions([course("zed", [session(iso)]), course("abe", [session(iso)])], NOW)
    expect(shown.map((s) => s.courseSlug)).toEqual(["abe", "zed"])
  })

  it("keeps at most the limit and still counts the rest", () => {
    const many = Array.from({ length: 15 }, (_, i) => session(`2027-02-${String(i + 1).padStart(2, "0")}T23:00:00Z`))
    const { shown, total } = pickUpcomingSessions([course("a", many)], NOW)
    expect(HOME_CLASS_LIMIT).toBe(12)
    expect(shown).toHaveLength(12)
    expect(total).toBe(15)
    expect(shown[0]?.startsAt).toBe("2027-02-01T23:00:00Z")
  })

  it("shows exactly the limit without a rest", () => {
    const twelve = Array.from({ length: 12 }, (_, i) => session(`2027-02-${String(i + 1).padStart(2, "0")}T23:00:00Z`))
    const { shown, total } = pickUpcomingSessions([course("a", twelve)], NOW)
    expect(shown).toHaveLength(12)
    expect(total).toBe(12)
  })

  it("drops cancelled, completed, past and already started sessions", () => {
    const entry = course("a", [
      session("2027-01-05T23:00:00Z", { status: "cancelled" }),
      session("2027-01-06T23:00:00Z", { status: "completed" }),
      session("2026-12-01T23:00:00Z"),
      session(NOW.toISOString()),
      session("2027-01-08T23:00:00Z"),
    ])
    const { shown, total } = pickUpcomingSessions([entry], NOW)
    expect(shown.map((s) => s.startsAt)).toEqual(["2027-01-08T23:00:00Z"])
    expect(total).toBe(1)
  })

  it("leaves online courses out", () => {
    const online = course("o", [session("2027-01-05T23:00:00Z")], { format: "online" })
    expect(pickUpcomingSessions([online], NOW)).toEqual({ shown: [], total: 0 })
  })

  it("returns nothing when no class is planned", () => {
    expect(pickUpcomingSessions([], NOW)).toEqual({ shown: [], total: 0 })
    expect(pickUpcomingSessions([course("a", [])], NOW)).toEqual({ shown: [], total: 0 })
  })

  it("carries the course name, slug and price", () => {
    const { shown } = pickUpcomingSessions([course("a", [session("2027-01-05T23:00:00Z")])], NOW)
    expect(shown[0]).toMatchObject({ courseSlug: "a", courseTitle: "A", price: { amount: 6500 } })
  })
})

describe("buildClassRows", () => {
  const picked = (...isos: string[]) =>
    pickUpcomingSessions([course("a", isos.map((i) => session(i)))], NOW).shown

  it("marks full, few and open from live seats", () => {
    const shown = picked("2027-01-05T23:00:00Z", "2027-01-06T23:00:00Z", "2027-01-07T23:00:00Z", "2027-01-08T23:00:00Z")
    const left = [0, 2, 3, 7]
    const rows = buildClassRows(shown, Object.fromEntries(shown.map((s, i) => [s.sessionId, left[i] ?? 0])))
    expect(rows.map((r) => [r.full, r.few])).toEqual([
      [true, false],
      [false, true],
      [false, true],
      [false, false],
    ])
  })

  it("counts a session with no seat figure as full, and never goes negative", () => {
    const shown = picked("2027-01-05T23:00:00Z", "2027-01-06T23:00:00Z")
    const rows = buildClassRows(shown, Object.fromEntries(shown.map((s) => [s.sessionId, -2])))
    expect(rows.map((r) => [r.seatsLeft, r.full])).toEqual([[0, true], [0, true]])
  })

  it("flags a row on the same studio day as the one above", () => {
    const shown = picked("2027-01-05T15:00:00Z", "2027-01-05T19:00:00Z", "2027-01-06T15:00:00Z")
    expect(buildClassRows(shown, {}).map((r) => r.sameDay)).toEqual([false, true, false])
  })
})

describe("studio day across winter and summer time", () => {
  it("puts a winter evening (UTC-5) on the studio day, not the UTC day", () => {
    // 6:30 p.m. EST on Jan 5 is 23:30 UTC the same day; 9:30 p.m. EST is 02:30 UTC on Jan 6.
    expect(studioDayKey("2027-01-06T02:30:00Z")).toBe("2027-01-05")
    expect(studioDayKey("2027-01-05T23:30:00Z")).toBe("2027-01-05")
  })

  it("puts a summer evening (UTC-4) on the studio day", () => {
    // 8:30 p.m. EDT on Jul 7 is 00:30 UTC on Jul 8.
    expect(studioDayKey("2027-07-08T00:30:00Z")).toBe("2027-07-07")
    expect(studioDayKey("2027-07-08T03:59:00Z")).toBe("2027-07-07")
    expect(studioDayKey("2027-07-08T04:00:00Z")).toBe("2027-07-08")
  })

  it("moves the midnight boundary by one hour between winter and summer", () => {
    expect(studioDayKey("2027-01-06T04:59:00Z")).toBe("2027-01-05")
    expect(studioDayKey("2027-01-06T05:00:00Z")).toBe("2027-01-06")
  })

  it("groups a late summer class with an earlier one the same studio day", () => {
    const shown = pickUpcomingSessions(
      [course("a", [session("2027-07-07T18:00:00Z"), session("2027-07-08T00:30:00Z"), session("2027-07-08T14:00:00Z")])],
      NOW,
    ).shown
    expect(buildClassRows(shown, {}).map((r) => r.sameDay)).toEqual([false, true, false])
  })
})

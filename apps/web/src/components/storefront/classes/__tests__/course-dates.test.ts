import { describe, expect, it } from "vitest"
import { summarizeCourseDates, upcomingOf } from "../course-dates"

const NOW = new Date("2027-01-01T12:00:00Z")
const s = (id: number, startsAt: string, status = "scheduled") => ({ id, startsAt, status })

describe("summarizeCourseDates", () => {
  it("says none when nothing is planned", () => {
    expect(summarizeCourseDates([], {}, NOW)).toEqual({ kind: "none" })
  })
  it("ignores past, started, cancelled and completed classes", () => {
    const sessions = [
      s(1, "2026-12-01T23:00:00Z"),
      s(2, "2027-01-01T11:59:00Z"),
      s(3, "2027-02-01T23:00:00Z", "cancelled"),
      s(4, "2027-02-02T23:00:00Z", "completed"),
    ]
    expect(summarizeCourseDates(sessions, { "1": 5, "2": 5, "3": 5, "4": 5 }, NOW)).toEqual({ kind: "none" })
  })
  it("gives the soonest class that still has places", () => {
    const sessions = [s(2, "2027-02-10T23:00:00Z"), s(1, "2027-02-03T23:00:00Z"), s(3, "2027-02-17T23:00:00Z")]
    expect(summarizeCourseDates(sessions, { "1": 0, "2": 4, "3": 9 }, NOW)).toEqual({
      kind: "next",
      startsAt: "2027-02-10T23:00:00Z",
      seatsLeft: 4,
    })
  })
  it("says full when classes exist but none has a place", () => {
    expect(summarizeCourseDates([s(1, "2027-02-03T23:00:00Z")], { "1": 0 }, NOW)).toEqual({ kind: "full" })
  })
  it("counts a session without a seat count as full", () => {
    expect(summarizeCourseDates([s(1, "2027-02-03T23:00:00Z")], {}, NOW)).toEqual({ kind: "full" })
  })
})

describe("upcomingOf", () => {
  it("sorts soonest first", () => {
    const out = upcomingOf([s(2, "2027-03-01T23:00:00Z"), s(1, "2027-02-01T23:00:00Z")], NOW)
    expect(out.map((x) => x.id)).toEqual([1, 2])
  })
})

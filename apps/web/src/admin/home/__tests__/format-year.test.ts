import { describe, expect, it } from "vitest"

import { dateWithYear, longDateWithYear, weekdayDate } from "../format"

// Montréal is UTC-5 in winter: 2027-01-01T04:30Z is still Dec 31 2026 there, 05:30Z is Jan 1 2027.
const NEW_YEAR_EVE = new Date("2027-01-01T04:30:00Z")
const NEW_YEAR = new Date("2027-01-01T05:30:00Z")

describe("dates with the year", () => {
  it("leaves the year out in the current year", () => {
    expect(dateWithYear("2026-12-29", "en", new Date("2026-12-30T15:00:00Z"))).toBe("Dec 29")
    expect(dateWithYear("2026-12-29", "es", new Date("2026-12-30T15:00:00Z"))).toBe("29 dic")
  })
  it("adds the year to an order of last year", () => {
    expect(dateWithYear("2025-12-29", "en", new Date("2026-12-30T15:00:00Z"))).toBe("Dec 29, 2025")
    expect(dateWithYear("2025-12-29", "es", new Date("2026-12-30T15:00:00Z"))).toBe("29 dic 2025")
  })
  it("uses the Montréal year on each side of New Year", () => {
    expect(dateWithYear("2026-12-31", "en", NEW_YEAR_EVE)).toBe("Dec 31")
    expect(dateWithYear("2026-12-31", "en", NEW_YEAR)).toBe("Dec 31, 2026")
    expect(dateWithYear("2027-01-02", "es", NEW_YEAR_EVE)).toBe("2 ene 2027")
    expect(dateWithYear("2027-01-02", "es", NEW_YEAR)).toBe("2 ene")
  })
  it("adds the year to the weekday and long forms too", () => {
    expect(weekdayDate("2025-12-29", "en", NEW_YEAR)).toBe("Mon Dec 29, 2025")
    expect(weekdayDate("2027-01-02", "en", NEW_YEAR)).toBe("Sat Jan 2")
    expect(longDateWithYear("2025-12-29", "en", NEW_YEAR)).toBe("Monday, December 29, 2025")
    expect(longDateWithYear("2027-01-02", "en", NEW_YEAR)).toBe("Saturday, January 2")
  })
})

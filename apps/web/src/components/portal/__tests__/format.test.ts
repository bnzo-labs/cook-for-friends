import { describe, expect, it } from "vitest"

import { sessionDateParts } from "../format"

describe("sessionDateParts", () => {
  // 01:30 UTC on Dec 21 is still the evening of Dec 20 in Montréal.
  const iso = "2026-12-21T01:30:00.000Z"

  it("uses the studio timezone, not UTC", () => {
    expect(sessionDateParts(iso, "en")).toMatchObject({ day: "20", weekday: "Sunday" })
  })

  it("keeps French names lowercase", () => {
    const parts = sessionDateParts(iso, "fr")
    expect(parts).toMatchObject({ day: "20", weekday: "dimanche" })
    expect(parts.month).toMatch(/^déc\.? 2026$/)
  })
})

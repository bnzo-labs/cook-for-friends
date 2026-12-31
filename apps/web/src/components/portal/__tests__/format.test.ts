import { describe, expect, it } from "vitest"

import { formatOrderDate } from "../format"

describe("formatOrderDate", () => {
  // 01:30 UTC on Dec 21 is still the evening of Dec 20 in Montréal.
  const iso = "2026-12-21T01:30:00.000Z"

  it("uses the studio timezone, not UTC", () => {
    expect(formatOrderDate(iso, "en")).toContain("20")
  })

  it("keeps French month names lowercase", () => {
    expect(formatOrderDate(iso, "fr")).toBe("20 décembre 2026")
  })
})

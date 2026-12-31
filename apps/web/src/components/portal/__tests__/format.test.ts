import { describe, expect, it } from "vitest"

import { accountPlaceLine } from "../classes/place"
import { formatOrderDate, hoursLeftCeil } from "../format"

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

describe("hoursLeftCeil (the hours in the cancel dialog)", () => {
  it("rounds up and never goes below 1", () => {
    expect(hoursLeftCeil(2.5)).toBe(3)
    expect(hoursLeftCeil(2)).toBe(2)
    expect(hoursLeftCeil(0.5)).toBe(1)
    expect(hoursLeftCeil(0)).toBe(1)
  })
})

describe("accountPlaceLine", () => {
  const base = { name: "Studio", address: "1 rue Test", city: "Montréal", mapsUrl: null }

  it("adds the postal code after the city", () => {
    expect(accountPlaceLine({ ...base, postalCode: "H2X 1Y4" })).toBe("Studio, 1 rue Test, Montréal, H2X 1Y4")
  })

  it("works without a postal code, and is empty when nothing is set", () => {
    expect(accountPlaceLine(base)).toBe("Studio, 1 rue Test, Montréal")
    expect(accountPlaceLine({ name: null, address: null, city: null, mapsUrl: "https://maps.example/x" })).toBe("")
  })
})

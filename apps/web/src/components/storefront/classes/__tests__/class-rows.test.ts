import { describe, expect, it } from "vitest"
import { formatDayMonth, longDay, placeLine, timeRange } from "../class-rows"

const plain = (s: string) => s.replace(/[\s  ]/g, " ")

describe("class row words", () => {
  it("writes the day in words, in the studio's time zone", () => {
    // 2027-01-06 02:30 UTC is still the evening of the 5th in Toronto
    expect(plain(longDay("2027-01-06T02:30:00Z", "en"))).toMatch(/^Tuesday,? January 5$/)
    expect(plain(longDay("2027-01-06T02:30:00Z", "fr"))).toBe("mardi 5 janvier")
  })
  it("writes the time range", () => {
    expect(plain(timeRange("2027-01-05T23:30:00Z", "2027-01-06T02:00:00Z", "fr"))).toBe("18 h 30 – 21 h")
  })
  it("writes a short day", () => {
    expect(plain(formatDayMonth("2027-01-05T23:30:00Z", "en"))).toMatch(/Tue,? Jan\.? 5/)
  })
  it("joins the parts of a place that are set", () => {
    expect(placeLine({ name: "Studio", address: "1 rue A", city: "Montréal", mapsUrl: null })).toBe("Studio, 1 rue A, Montréal")
    expect(placeLine({ name: null, address: " ", city: "Montréal", mapsUrl: null })).toBe("Montréal")
    expect(placeLine({ name: null, address: null, city: null, mapsUrl: "x" })).toBe("")
  })
})

import { describe, expect, it } from "vitest"
import { classPrice, dateParts, startTime } from "../format"
import { headingLength } from "../HomeOpening"

const plain = (s: string) => s.replace(/[\s  ]/g, " ")

describe("headingLength", () => {
  it("leaves the approved headlines at full size", () => {
    expect(headingLength("La pâtisserie, ça se fait entre amis.")).toBeUndefined()
    expect(headingLength("Pastry is better made with friends.")).toBeUndefined()
  })
  it("shrinks long and longer headlines", () => {
    expect(headingLength("La pâtisserie se fait entre amis, en petit groupe, à Laval !")).toBe("long")
    expect(headingLength("x".repeat(81))).toBe("longer")
  })
})

describe("studio time and date", () => {
  it("shows winter evening in Toronto time (UTC-5)", () => {
    expect(plain(startTime("2027-01-05T23:30:00Z", "fr"))).toBe("18 h 30")
    expect(plain(startTime("2027-01-05T23:30:00Z", "en"))).toMatch(/^6:30 p\.m\.$/i)
  })
  it("shows summer evening in Toronto time (UTC-4)", () => {
    expect(plain(startTime("2027-07-07T22:30:00Z", "fr"))).toBe("18 h 30")
  })
  it("drops the minutes on the hour", () => {
    expect(plain(startTime("2027-01-09T15:00:00Z", "fr"))).toBe("10 h")
    expect(plain(startTime("2027-01-09T13:00:00Z", "fr"))).toBe("8 h")
    expect(plain(startTime("2027-01-09T05:00:00Z", "fr"))).toBe("0 h")
  })
  it("gives the day of the studio, not of UTC", () => {
    expect(dateParts("2027-01-06T02:30:00Z", "fr").day).toBe("5")
    expect(dateParts("2027-07-08T00:30:00Z", "en").day).toBe("7")
  })
})

describe("classPrice", () => {
  it("drops the cents on whole dollars", () => {
    expect(plain(classPrice({ amount: 6500, currency: "cad" }, "fr"))).toBe("65 $")
    expect(classPrice({ amount: 6500, currency: "cad" }, "en")).toBe("$65")
  })
  it("keeps cents when there are some", () => {
    expect(plain(classPrice({ amount: 6550, currency: "cad" }, "fr"))).toBe("65,50 $")
  })
})

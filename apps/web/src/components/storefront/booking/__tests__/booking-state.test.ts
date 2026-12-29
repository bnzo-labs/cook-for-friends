import { describe, expect, it } from "vitest"
import {
  HARD_MAX_SEATS,
  applyAvailability,
  effectiveBuyerEmail,
  formatCents,
  guestCountFor,
  joinWhen,
  lineTotalCents,
  placesLimit,
  seatNumbers,
} from "../booking-state"

const plain = (s: string) => s.replace(/[\s  ]/g, " ")

describe("placesLimit", () => {
  it("is the site setting when more places are left", () => {
    expect(placesLimit(6, 10)).toBe(6)
  })
  it("never exceeds the places left", () => {
    expect(placesLimit(6, 2)).toBe(2)
    expect(placesLimit(6, 1)).toBe(1)
  })
  it("is 0 when the class is full", () => {
    expect(placesLimit(6, 0)).toBe(0)
    expect(placesLimit(6, -3)).toBe(0)
  })
  it("never exceeds 10, whatever the setting", () => {
    expect(placesLimit(50, 40)).toBe(HARD_MAX_SEATS)
  })
  it("treats a setting below 1 or not a number as 1", () => {
    expect(placesLimit(0, 5)).toBe(1)
    expect(placesLimit(Number.NaN, 5)).toBe(1)
    expect(placesLimit(3.9, 5)).toBe(3)
  })
})

describe("seatNumbers", () => {
  it("counts from 1 to the limit", () => {
    expect(seatNumbers(4)).toEqual([1, 2, 3, 4])
  })
  it("always has at least one seat", () => {
    expect(seatNumbers(0)).toEqual([1])
  })
})

describe("totals", () => {
  it("multiplies the price of one place", () => {
    expect(lineTotalCents(6500, 1)).toBe(6500)
    expect(lineTotalCents(6500, 3)).toBe(19500)
  })
  it("never goes below 0", () => {
    expect(lineTotalCents(-5, 2)).toBe(0)
    expect(lineTotalCents(6500, -1)).toBe(0)
  })
  it("formats in the buyer's language", () => {
    expect(plain(formatCents(19500, "fr-CA"))).toBe("195,00 $")
    expect(formatCents(19500, "en-CA")).toBe("$195.00")
  })
})

describe("guests and email", () => {
  it("one guest fewer than places", () => {
    expect(guestCountFor(1)).toBe(0)
    expect(guestCountFor(3)).toBe(2)
  })
  it("the buyer's email counts only from two places", () => {
    expect(effectiveBuyerEmail(1, "a@b.co")).toBe("")
    expect(effectiveBuyerEmail(2, "a@b.co")).toBe("a@b.co")
  })
})

describe("applyAvailability (what the sheet does with checkout's answer)", () => {
  const state = { maxQty: 6, quantity: 4, soldOut: false }
  it("sold out: no places, the form is locked", () => {
    const r = applyAvailability(state, 0)
    expect(r.state).toEqual({ maxQty: 0, quantity: 4, soldOut: true })
    expect(r.notice).toEqual({ kind: "sold_out" })
  })
  it("a missing number counts as sold out", () => {
    expect(applyAvailability(state, null).state.soldOut).toBe(true)
  })
  it("fewer places left: the choice comes down to what is left", () => {
    const r = applyAvailability(state, 2)
    expect(r.state).toEqual({ maxQty: 2, quantity: 2, soldOut: false })
    expect(r.notice).toEqual({ kind: "seats_left", count: 2 })
  })
  it("never raises the limit the form started with", () => {
    const r = applyAvailability({ maxQty: 4, quantity: 3, soldOut: false }, 7)
    expect(r.state.maxQty).toBe(4)
    expect(r.state.quantity).toBe(3)
    expect(r.notice).toEqual({ kind: "seats_left", count: 7 })
  })
  it("keeps a choice that still fits", () => {
    expect(applyAvailability({ ...state, quantity: 1 }, 3).state.quantity).toBe(1)
  })
})

describe("joinWhen", () => {
  it("joins day and time, dropping an empty part", () => {
    expect(joinWhen("mercredi 2 décembre", "18 h 30")).toBe("mercredi 2 décembre, 18 h 30")
    expect(joinWhen("mercredi 2 décembre", " ")).toBe("mercredi 2 décembre")
  })
})

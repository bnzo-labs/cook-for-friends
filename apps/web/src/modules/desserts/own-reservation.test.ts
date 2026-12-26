import { describe, expect, it } from "vitest"
import { cartDigest, subtractCounts } from "./own-reservation"

describe("subtractCounts", () => {
  it("frees the window that held only the customer's own reservation", () => {
    const booked = { pickup: { "2027-02-01": { am: 1, pm: 2 } }, delivery: { "2027-02-02": { am: 1 } } }
    const own = { pickup: { "2027-02-01": { am: 1, pm: 1 } } }
    expect(subtractCounts(booked, own)).toEqual({
      pickup: { "2027-02-01": { pm: 1 } },
      delivery: { "2027-02-02": { am: 1 } },
    })
  })
  it("never goes below zero and keeps the input unchanged", () => {
    const booked = { pickup: { "2027-02-01": { am: 1 } } }
    expect(subtractCounts(booked, { pickup: { "2027-02-01": { am: 5 } } })).toEqual({})
    expect(booked).toEqual({ pickup: { "2027-02-01": { am: 1 } } })
  })
  it("returns the counts as they are when there is nothing to leave out", () => {
    const booked = { pickup: { "2027-02-01": { am: 2 } } }
    expect(subtractCounts(booked, {})).toEqual(booked)
  })
})

describe("cartDigest", () => {
  it("is a SHA-256 hex string", () => {
    expect(cartDigest("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
  })
})

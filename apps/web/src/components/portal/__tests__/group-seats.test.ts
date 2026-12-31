import { describe, expect, it } from "vitest"

import { groupSeatsByClass } from "../classes/group-seats"
import type { SeatRow } from "../data"

const place = { name: "Studio", address: "1 rue Test", city: "Montréal", mapsUrl: null }

function seat(over: Partial<SeatRow> & { enrollmentId: string }): SeatRow {
  return {
    sessionId: "s1",
    courseTitle: "Pâtes fraîches",
    startsAt: "2027-03-10T22:00:00.000Z",
    endsAt: "2027-03-11T01:00:00.000Z",
    place,
    status: "confirmed",
    attendance: "unknown",
    isGuestSeat: false,
    isOwnSeat: true,
    guestName: null,
    bookedByMe: true,
    buyerCustomerId: "c1",
    upcoming: true,
    ...over,
  } as SeatRow
}

const guest = (id: string, name: string) => seat({ enrollmentId: id, isOwnSeat: false, isGuestSeat: true, guestName: name })

describe("groupSeatsByClass", () => {
  it("puts several seats of one class in one group, own seat first", () => {
    const { upcoming } = groupSeatsByClass([guest("3", "Gus"), seat({ enrollmentId: "1" }), guest("2", "Gia")])
    expect(upcoming).toHaveLength(1)
    // "Gia" sorts before "Gus"
    expect(upcoming[0]!.seats.map((s) => s.enrollmentId)).toEqual(["1", "2", "3"])
  })

  it("merges seats from two orders for the same class", () => {
    const { upcoming } = groupSeatsByClass([seat({ enrollmentId: "1" }), guest("2", "Gia")])
    expect(upcoming).toHaveLength(1)
    expect(upcoming[0]!.seats).toHaveLength(2)
  })

  it("guest view: one group with the guest's own seat, not booked by them", () => {
    const { upcoming } = groupSeatsByClass([seat({ enrollmentId: "9", bookedByMe: false, buyerCustomerId: "c2" })])
    expect(upcoming).toHaveLength(1)
    expect(upcoming[0]!.seats[0]).toMatchObject({ isOwnSeat: true, bookedByMe: false })
  })

  it("keeps a cancelled seat beside a confirmed one, cancelled last", () => {
    const { upcoming } = groupSeatsByClass([seat({ enrollmentId: "1", status: "cancelled" }), guest("2", "Gus")])
    expect(upcoming[0]!.seats.map((s) => [s.enrollmentId, s.status])).toEqual([
      ["2", "confirmed"],
      ["1", "cancelled"],
    ])
    expect(upcoming[0]!.allOff).toBe(false)
  })

  it("marks a class with no confirmed seat as all off", () => {
    const { upcoming } = groupSeatsByClass([seat({ enrollmentId: "1", status: "refunded" })])
    expect(upcoming[0]!.allOff).toBe(true)
  })

  it("splits upcoming (soonest first) from past (newest first)", () => {
    const { upcoming, past } = groupSeatsByClass([
      seat({ enrollmentId: "1", sessionId: "late", startsAt: "2027-05-01T20:00:00.000Z" }),
      seat({ enrollmentId: "2", sessionId: "soon", startsAt: "2027-03-01T20:00:00.000Z" }),
      seat({ enrollmentId: "3", sessionId: "old", startsAt: "2026-01-01T20:00:00.000Z", upcoming: false }),
      seat({ enrollmentId: "4", sessionId: "older", startsAt: "2025-01-01T20:00:00.000Z", upcoming: false }),
    ])
    expect(upcoming.map((g) => g.sessionId)).toEqual(["soon", "late"])
    expect(past.map((g) => g.sessionId)).toEqual(["old", "older"])
  })

  it("returns nothing for no seats", () => {
    expect(groupSeatsByClass([])).toEqual({ upcoming: [], past: [] })
  })
})

describe("groupSeatsByClass ordinals", () => {
  it("keeps each same-name guest's number after one of them is cancelled", () => {
    const before = groupSeatsByClass([guest("33", "Alex Martin"), guest("34", "Alex Martin")]).upcoming[0]!
    expect(before.ordinals).toEqual({ "33": 1, "34": 2 })
    const cancelled = seat({ enrollmentId: "33", isOwnSeat: false, isGuestSeat: true, guestName: "Alex Martin", status: "cancelled" })
    const after = groupSeatsByClass([cancelled, guest("34", "Alex Martin")]).upcoming[0]!
    // The cancelled seat is listed last, yet nobody is renumbered.
    expect(after.seats.map((s) => s.enrollmentId)).toEqual(["34", "33"])
    expect(after.ordinals).toEqual({ "33": 1, "34": 2 })
  })

  it("does the same for guests without a name, in numeric id order", () => {
    const none = (id: string, status: SeatRow["status"] = "confirmed") =>
      seat({ enrollmentId: id, isOwnSeat: false, isGuestSeat: true, guestName: null, status })
    const g = groupSeatsByClass([none("10"), none("9", "cancelled")]).upcoming[0]!
    expect(g.ordinals).toEqual({ "9": 1, "10": 2 })
  })
})

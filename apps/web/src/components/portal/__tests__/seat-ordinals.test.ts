import { describe, expect, it } from "vitest"

import type { SeatRow } from "../data"
import { seatOrdinals } from "../classes/group-seats"

const seat = (id: number, guestName: string | null, isOwnSeat = false): SeatRow =>
  ({ enrollmentId: id, guestName, isOwnSeat }) as unknown as SeatRow

describe("seatOrdinals", () => {
  it("numbers guests who share a name, or have none, and nobody else", () => {
    const out = seatOrdinals([seat(1, null, true), seat(2, "Alex Martin"), seat(3, " alex martin "), seat(4, "Bo Dos"), seat(5, null), seat(6, null)])
    expect(out).toEqual({ "2": 1, "3": 2, "5": 1, "6": 2 })
  })
  it("gives no number when every name differs, and never counts the viewer's own seat", () => {
    expect(seatOrdinals([seat(1, null, true), seat(2, null, true), seat(3, "Ana Uno")])).toEqual({})
  })
})

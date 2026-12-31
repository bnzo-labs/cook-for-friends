import type { ClassPlace } from "@/components/storefront/classes/class-rows"

import type { SeatRow } from "../data"

/** Every seat the viewer can see for one dated class, from any order. */
export type ClassGroup = {
  sessionId: string
  courseTitle: string
  startsAt: string
  endsAt: string
  place: ClassPlace
  upcoming: boolean
  /** Confirmed seats first (own seat, then guests by name); cancelled and refunded seats last. */
  seats: SeatRow[]
  /** No confirmed seat is left: the row is shown quieter. */
  allOff: boolean
}

function compareSeats(a: SeatRow, b: SeatRow): number {
  const off = Number(a.status !== "confirmed") - Number(b.status !== "confirmed")
  if (off !== 0) return off
  const own = Number(!a.isOwnSeat) - Number(!b.isOwnSeat)
  if (own !== 0) return own
  const name = (a.guestName ?? "").localeCompare(b.guestName ?? "")
  return name || String(a.enrollmentId).localeCompare(String(b.enrollmentId), undefined, { numeric: true })
}

/**
 * One group per class (session), whatever the number of seats or orders.
 * Upcoming classes come soonest first, past classes newest first.
 */
export function groupSeatsByClass(seats: readonly SeatRow[]): { upcoming: ClassGroup[]; past: ClassGroup[] } {
  const bySession = new Map<string, SeatRow[]>()
  for (const seat of seats) {
    const key = String(seat.sessionId)
    bySession.set(key, [...(bySession.get(key) ?? []), seat])
  }
  const groups = [...bySession.entries()].map(([sessionId, rows]): ClassGroup => {
    const first = rows[0]!
    const sorted = [...rows].sort(compareSeats)
    return {
      sessionId,
      courseTitle: first.courseTitle,
      startsAt: first.startsAt,
      endsAt: first.endsAt,
      place: first.place,
      upcoming: first.upcoming,
      seats: sorted,
      allOff: sorted.every((s) => s.status !== "confirmed"),
    }
  })
  const time = (g: ClassGroup) => new Date(g.startsAt).getTime()
  return {
    upcoming: groups.filter((g) => g.upcoming).sort((a, b) => time(a) - time(b)),
    past: groups.filter((g) => !g.upcoming).sort((a, b) => time(b) - time(a)),
  }
}

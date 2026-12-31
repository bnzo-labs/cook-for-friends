import type { SeatRow } from "../data"
import type { AccountPlace } from "./place"

/** Every seat the viewer can see for one dated class, from any order. */
export type ClassGroup = {
  sessionId: string
  courseTitle: string
  startsAt: string
  endsAt: string
  place: AccountPlace
  upcoming: boolean
  /** Confirmed seats first (own seat, then guests by name); cancelled and refunded seats last. */
  seats: SeatRow[]
  /** No confirmed seat is left: the row is shown quieter. */
  allOff: boolean
  /** Numbers for people who cannot be told apart by name, by enrollment id (see `seatOrdinals`). */
  ordinals: Record<string, number>
}

/**
 * A number for each person who cannot be told apart by name on one class: two guests called the same,
 * or two with no name. Everyone else has none. Keys are enrollment ids. Never uses an email.
 * Numbered by enrollment id, whatever the status or the display order, so cancelling one seat never
 * moves the numbers of the others.
 */
export function seatOrdinals(input: readonly SeatRow[]): Record<string, number> {
  const seats = [...input].sort((a, b) => String(a.enrollmentId).localeCompare(String(b.enrollmentId), undefined, { numeric: true }))
  const key = (s: SeatRow): string | null => (s.isOwnSeat ? null : (s.guestName ?? "").trim().toLocaleLowerCase())
  const total = new Map<string, number>()
  for (const s of seats) {
    const k = key(s)
    if (k !== null) total.set(k, (total.get(k) ?? 0) + 1)
  }
  const seen = new Map<string, number>()
  const out: Record<string, number> = {}
  for (const s of seats) {
    const k = key(s)
    if (k === null || (total.get(k) ?? 0) < 2) continue
    const n = (seen.get(k) ?? 0) + 1
    seen.set(k, n)
    out[String(s.enrollmentId)] = n
  }
  return out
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
      ordinals: seatOrdinals(sorted),
    }
  })
  const time = (g: ClassGroup) => new Date(g.startsAt).getTime()
  return {
    upcoming: groups.filter((g) => g.upcoming).sort((a, b) => time(a) - time(b)),
    past: groups.filter((g) => !g.upcoming).sort((a, b) => time(b) - time(a)),
  }
}

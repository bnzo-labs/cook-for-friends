/**
 * Rules for the Classes list. Pure: no database, no clock except the `now` you pass.
 * "Upcoming" means the class starts today (Montréal) or later, so today's classes stay
 * in Upcoming until midnight in Montréal.
 */
import { dayKeyOf, startOfDay } from "../home/week"

export const CLASS_FILTERS = ["upcoming", "slow", "waiting", "past", "cancelled"] as const
export type ClassFilter = (typeof CLASS_FILTERS)[number]

export type ClassStatus = "cancelled" | "completed" | "full" | "slow" | "open"

export type ClassRow = {
  id: number
  courseTitle: string
  startsAt: string
  /** Montréal calendar day of `startsAt`. */
  day: string
  capacity: number
  /** Confirmed seats only. */
  confirmed: number
  left: number
  waiting: number
  status: ClassStatus
}

/** The first instant that counts as upcoming: midnight at the start of today in Montréal. */
export function upcomingFrom(now: Date): Date {
  return startOfDay(dayKeyOf(now))
}

export function isUpcoming(startsAt: string | Date, now: Date): boolean {
  return new Date(startsAt).getTime() >= upcomingFrom(now).getTime()
}

/** Less than half of the seats taken. A class with no seats is never "slow". */
export function isSlow(confirmed: number, capacity: number): boolean {
  return capacity > 0 && confirmed * 2 < capacity
}

export function statusOf(input: { cancelled: boolean; completed?: boolean; startsAt: string; confirmed: number; capacity: number }, now: Date): ClassStatus {
  if (input.cancelled) return "cancelled"
  if (input.completed || !isUpcoming(input.startsAt, now)) return "completed"
  if (input.capacity > 0 && input.confirmed >= input.capacity) return "full"
  return isSlow(input.confirmed, input.capacity) ? "slow" : "open"
}

export function toClassRow(
  doc: { id: number; startsAt: string; capacity: number; cancelled: boolean; completed?: boolean; courseTitle: string },
  confirmed: number,
  waiting: number,
  now: Date,
): ClassRow {
  return {
    id: doc.id,
    courseTitle: doc.courseTitle,
    startsAt: doc.startsAt,
    day: dayKeyOf(doc.startsAt),
    capacity: doc.capacity,
    confirmed,
    left: Math.max(0, doc.capacity - confirmed),
    waiting,
    status: statusOf({ ...doc, confirmed }, now),
  }
}

const byStart = (a: ClassRow, b: ClassRow) => a.startsAt.localeCompare(b.startsAt) || a.id - b.id

/** The upcoming filters work on every upcoming class, soonest first. */
export function filterUpcoming(rows: readonly ClassRow[], filter: "upcoming" | "slow" | "waiting"): ClassRow[] {
  const sorted = rows.filter((r) => r.status !== "cancelled").slice().sort(byStart)
  if (filter === "slow") return sorted.filter((r) => isSlow(r.confirmed, r.capacity))
  if (filter === "waiting") return sorted.filter((r) => r.waiting > 0)
  return sorted
}

/** Tick marks: one per seat (at most 24), `filled` of them dark. Never fills past capacity. */
export function ticksOf(confirmed: number, capacity: number): { total: number; filled: number } {
  const total = Math.max(0, Math.min(capacity, 24))
  const filled = capacity > 0 ? Math.round((Math.min(confirmed, capacity) / capacity) * total) : 0
  return { total, filled }
}

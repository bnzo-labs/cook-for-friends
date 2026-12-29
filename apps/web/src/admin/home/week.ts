/**
 * Calendar weeks in Montréal time. Dates are stored in UTC; the server runs in UTC,
 * so every day boundary is resolved through America/Toronto here.
 * A "day key" is a Montréal calendar day, `YYYY-MM-DD`.
 */
import { montrealMidnight } from "../views/dashboard-data"

export const WEEKS_SHOWN = 2
const DAY_MS = 86_400_000
const dayKeyFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Toronto" })
const fromKey = (key: string) => new Date(`${key}T00:00:00Z`)
const toKey = (d: Date) => d.toISOString().slice(0, 10)
/** A real calendar day written `YYYY-MM-DD` (rejects 2027-02-30 and 2027-13-01). */
const isDayKey = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(fromKey(v).getTime()) && toKey(fromKey(v)) === v

/** The Montréal calendar day of an instant. */
export function dayKeyOf(instant: Date | string): string {
  return dayKeyFormat.format(typeof instant === "string" ? new Date(instant) : instant)
}

export function addDays(key: string, days: number): string {
  return toKey(new Date(fromKey(key).getTime() + days * DAY_MS))
}

/** The Monday of the week that holds `key`. */
export function mondayOf(key: string): string {
  const weekday = fromKey(key).getUTCDay() // 0 = Sunday
  return addDays(key, -((weekday + 6) % 7))
}

/** The instant a Montréal calendar day begins. DST-safe: the offset is read for that day. */
export function startOfDay(key: string): Date {
  return montrealMidnight(fromKey(key))
}

export type CalendarWeeks = {
  /** Monday of the first week shown. */
  start: string
  /** Monday of the current week in Montréal. */
  currentStart: string
  today: string
  /** Fourteen day keys, Monday first. */
  days: string[]
  /** Range for queries: [from, to). */
  from: Date
  to: Date
  prev: string
  next: string
  isCurrent: boolean
}

/**
 * `param` is the `week` value of the URL: any valid `YYYY-MM-DD`, snapped to its Monday.
 * Anything else (missing, malformed, impossible date) falls back to the current week.
 */
export function resolveWeeks(param: string | string[] | undefined, now = new Date()): CalendarWeeks {
  const today = dayKeyOf(now)
  const currentStart = mondayOf(today)
  const raw = Array.isArray(param) ? param[0] : param
  const start = typeof raw === "string" && isDayKey(raw) ? mondayOf(raw) : currentStart
  const days = Array.from({ length: WEEKS_SHOWN * 7 }, (_, i) => addDays(start, i))
  return {
    start,
    currentStart,
    today,
    days,
    from: startOfDay(start),
    to: startOfDay(addDays(start, WEEKS_SHOWN * 7)),
    prev: addDays(start, -7),
    next: addDays(start, 7),
    isCurrent: start === currentStart,
  }
}

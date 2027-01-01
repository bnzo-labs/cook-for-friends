import { dayKeyOf } from "../home/week"
import type { Lang } from "../frame/strings"
import { labels } from "./strings"

export const blank = { course: "", date: "", start: "", end: "", capacity: "", name: "", address: "", city: "", postalCode: "", mapsUrl: "", level: "", notes: "" }
export type Draft = typeof blank
export type Errors = Partial<Record<keyof Draft, string>>
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
export const localTime = (iso: string) => clock.format(new Date(iso))

export function validDay(day: string) {
  const date = new Date(day + "T00:00Z")
  return /^[1-9]\d{3}-\d\d-\d\d$/.test(day) && Number.isFinite(+date) && date.toISOString().startsWith(day)
}

/** A typed date as `YYYY-MM-DD`, or null. Only that form is read; the long form the field shows is never re-read. */
export const parseDay = (text: string) => (validDay(text.trim()) ? text.trim() : null)

export const validTime =(time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)

/**
 * What a person may type in a time field, as `HH:MM`, or null when it isn't a time yet.
 * Accepts 18:30, 1830, 6:30 PM, 6:30pm, 6:30 p. m., 6:30 p.m. (and 6 pm), in any letter case.
 */
export function parseTime(text: string): string | null {
  const clean = text.replace(/[\s  ]+/g, " ").trim().toLowerCase()
  const m = /^(\d{1,2})(?::?(\d{2}))?(?: ?([ap])\. ?m\.?| ?([ap])m)?$/.exec(clean)
  if (!m) return null
  const meridiem = m[3] ?? m[4]
  // Without am/pm the minutes are required: "18" or "7:" aren't times.
  if (!meridiem && m[2] === undefined) return null
  let hour = Number(m[1])
  const minute = Number(m[2] ?? 0)
  if (minute > 59) return null
  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (meridiem === "p" ? 12 : 0)
  } else if (hour > 23) return null
  return String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0")
}

/** Every `step` minutes of the day as `HH:MM`, optionally only those after `after`. */
export function timeSlots(step = 30, after = ""): string[] {
  const slots: string[] = []
  for (let m = 0; m < 24 * 60; m += step) slots.push(String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"))
  return validTime(after) ? slots.filter(s => s > after) : slots
}
// Round-trip both Montréal offsets. Skip nonexistent spring times and use the first fall occurrence.
export function instant(day: string, time: string) {
  if (!validDay(day) || !validTime(time)) return null
  for (const offset of ["-04:00", "-05:00"]) {
    const date = new Date(day + "T" + time + offset)
    if (dayKeyOf(date) === day && clock.format(date) === time) return date.toISOString()
  }
  return null
}

export function validate(d: Draft, lang: Lang, now = new Date()) {
  const t = labels[lang]
  const errors: Errors = {}
  const start = instant(d.date, d.start)
  const end = instant(d.date, d.end)
  if (!/^[1-9]\d*$/.test(d.course) || !Number.isSafeInteger(Number(d.course))) errors.course = t.choose
  if (!validDay(d.date)) errors.date = d.date ? t.day : t.missingDate
  else if (d.date < dayKeyOf(now)) errors.date = t.past
  if (!validTime(d.start) || (!errors.date && !start)) errors.start = d.start ? t.time : t.missingStart
  else if (!errors.date && start && start <= now.toISOString()) errors.start = t.future
  if (!validTime(d.end) || (!errors.date && !end)) errors.end = d.end ? t.time : t.missingEnd
  else if (start && end && end <= start) errors.end = t.later
  if (!/^\d+$/.test(d.capacity) || !Number.isSafeInteger(Number(d.capacity)) || Number(d.capacity) < 1) errors.capacity = t.seats
  if (d.mapsUrl && (!/^https?:\/\//i.test(d.mapsUrl) || !URL.canParse(d.mapsUrl))) errors.mapsUrl = t.url
  if (d.level && !["beginner", "intermediate", "advanced"].includes(d.level)) errors.level = t.levelBad
  return { errors, start, end }
}

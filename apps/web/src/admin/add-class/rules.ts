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

const validTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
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

import type { Locale } from "@/i18n/locales"

/**
 * Long date for a Montréal calendar date (`YYYY-MM-DD`). The date is read as a calendar day
 * and formatted in UTC, so no timezone can move it to the day before or after.
 */
export function formatCalendarDate(date: string, locale: Locale): string {
  const match = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date)
  if (!match) return date
  const [, y, m, d] = match.map(Number) as [number, number, number, number]
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-CA" : "en-CA", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d)))
}

/** A `HH:mm` time as the language writes it: `14 h 30` in French, `2:30 p.m.` in English. */
export function formatClock(time: string, locale: Locale): string {
  const match = /^(\d\d):(\d\d)$/.exec(time)
  if (!match) return time
  const [h, m] = [Number(match[1]), Number(match[2])]
  if (locale === "fr") return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`
}

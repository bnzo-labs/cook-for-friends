import type { Lang } from "../frame/strings"

const localeOf = (lang: Lang) => (lang === "en" ? "en-CA" : "es-419")

/** A Montréal calendar day (`YYYY-MM-DD`) as a date that prints the same in any zone. */
const dayDate = (key: string) => new Date(`${key}T12:00:00Z`)

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function formatTime(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(localeOf(lang), { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" }).format(new Date(iso))
}

export function weekdayShort(key: string, lang: Lang): string {
  return cap(new Intl.DateTimeFormat(localeOf(lang), { timeZone: "UTC", weekday: "short" }).format(dayDate(key)).replace(".", ""))
}

export function weekdayLong(key: string, lang: Lang): string {
  return cap(new Intl.DateTimeFormat(localeOf(lang), { timeZone: "UTC", weekday: "long" }).format(dayDate(key)))
}

/** "Dec 29" / "29 dic". */
export function monthDay(key: string, lang: Lang): string {
  return new Intl.DateTimeFormat(localeOf(lang), { timeZone: "UTC", month: "short", day: "numeric" }).format(dayDate(key)).replace(".", "")
}

export function longDate(key: string, lang: Lang): string {
  return cap(new Intl.DateTimeFormat(localeOf(lang), { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(dayDate(key)))
}

const montrealYear = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric" })
const isThisYear = (key: string, now: Date) => key.slice(0, 4) === montrealYear.format(now)

/** "Dec 29" / "29 dic" in the current Montréal year, "Dec 29, 2025" / "29 dic 2025" in any other. */
export function dateWithYear(key: string, lang: Lang, now: Date = new Date()): string {
  if (isThisYear(key, now)) return monthDay(key, lang)
  return new Intl.DateTimeFormat(localeOf(lang), { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(dayDate(key)).replace(".", "")
}

/** The weekday and `dateWithYear`: "Sat Dec 29" / "Sat Dec 29, 2025". */
export function weekdayDate(key: string, lang: Lang, now: Date = new Date()): string {
  return `${weekdayShort(key, lang)} ${dateWithYear(key, lang, now)}`
}

/** `longDate`, with the year when it isn't the current Montréal year. */
export function longDateWithYear(key: string, lang: Lang, now: Date = new Date()): string {
  if (isThisYear(key, now)) return longDate(key, lang)
  return cap(new Intl.DateTimeFormat(localeOf(lang), { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(dayDate(key)))
}

export const dayNumber = (key: string) => String(Number(key.slice(8, 10)))

/** "Dec 28 – Jan 10". */
export function rangeLabel(first: string, last: string, lang: Lang): string {
  return `${monthDay(first, lang)} – ${monthDay(last, lang)}`
}

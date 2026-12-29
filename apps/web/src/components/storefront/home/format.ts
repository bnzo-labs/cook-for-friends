import type { Locale, Money } from "@/modules/_shared"

const TZ = "America/Toronto"
const intl = (locale: Locale): string => (locale === "fr" ? "fr-CA" : "en-CA")

/** Day number, short weekday and short month in the studio's timezone (stored UTC, shown America/Toronto). */
export function dateParts(iso: string, locale: Locale): { day: string; weekday: string; month: string } {
  const date = new Date(iso)
  const part = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(intl(locale), { timeZone: TZ, ...opts }).format(date)
  return {
    day: part({ day: "numeric" }),
    weekday: part({ weekday: "short" }),
    month: part({ month: "short" }),
  }
}

/** "18 h 30" / "6:30 p.m."; the minutes are left out on the hour ("10 h" / "10 a.m."). */
export function startTime(iso: string, locale: Locale): string {
  const date = new Date(iso)
  const minutes = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, minute: "numeric" }).format(date)
  const onTheHour = Number(minutes) === 0
  const time = new Intl.DateTimeFormat(intl(locale), {
    timeZone: TZ,
    hour: "numeric",
    ...(onTheHour ? {} : { minute: "2-digit" }),
  }).format(date)
  // fr-CA writes "08 h" on the hour but "8 h 30" with minutes: never a leading zero here.
  return time.replace(/^0(?=\d)/, "")
}

/** "65 $" / "$65"; cents only when there are some. */
export function classPrice(price: Money, locale: Locale): string {
  const whole = price.amount % 100 === 0
  return new Intl.NumberFormat(intl(locale), {
    style: "currency",
    currency: price.currency.toUpperCase(),
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(price.amount / 100)
}

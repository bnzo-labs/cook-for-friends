import type { Locale, Money } from "@/modules/_shared"
import { startTime } from "../home/format"

/** Where a class takes place, as the catalog gives it. */
export interface ClassPlace {
  name: string | null
  address: string | null
  city: string | null
  mapsUrl: string | null
}

/**
 * One dated class as the list and the sheet need it. Plain data, built on the server and sent to the browser.
 * `seatsLeft` is read per request from commerce; the browser only lowers it when checkout says so.
 */
export interface ClassRowData {
  sessionId: string
  courseId: number
  courseSlug: string
  courseTitle: string
  startsAt: string
  endsAt: string
  seatsLeft: number
  /** Same studio day as the row above: the date is not repeated. */
  sameDay: boolean
  price: Money
  place: ClassPlace
  /** Where the row leads without JavaScript: the booking page, or the class page when full. */
  href: string
}

const TZ = "America/Toronto"
const intl = (locale: Locale): string => (locale === "fr" ? "fr-CA" : "en-CA")

/** "mercredi 2 décembre" / "Wednesday, December 2" in the studio's time zone. */
export function longDay(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intl(locale), {
    timeZone: TZ,
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date(iso))
}

/** "mer. 2 déc." / "Wed, Dec 2" in the studio's time zone. */
export function formatDayMonth(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intl(locale), {
    timeZone: TZ,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(iso))
}

/** "18 h 30 – 21 h" / "6:30 p.m. – 9 p.m." */
export function timeRange(startsAt: string, endsAt: string, locale: Locale): string {
  return `${startTime(startsAt, locale)} – ${startTime(endsAt, locale)}`
}

/** "Studio, 123 rue X, Montréal": the parts that are set. */
export function placeLine(place: ClassPlace): string {
  return [place.name, place.address, place.city].filter((p): p is string => Boolean(p && p.trim())).join(", ")
}

/** A row can still be booked while it has places left. */
export const isBookable = (row: Pick<ClassRowData, "seatsLeft">): boolean => row.seatsLeft > 0

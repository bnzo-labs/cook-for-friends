import { getPathname } from "@/i18n/navigation"
import type { Locale, Money } from "@/modules/_shared"
import type { SessionSummary } from "@/modules/catalog"
import { buildClassRows, pickUpcomingSessions, type ClassRow } from "../home/upcoming-classes"
import type { ClassRowData } from "./class-rows"

/** Where a row leads without JavaScript: the booking page, or the class page when full. */
export function rowHref(row: Pick<ClassRow, "sessionId" | "courseSlug" | "full">, locale: Locale): string {
  return row.full
    ? getPathname({ locale, href: { pathname: "/courses/[slug]", params: { slug: row.courseSlug } } })
    : getPathname({ locale, href: { pathname: "/cart", query: { session: row.sessionId } } })
}

/** Rows built on the server, ready to send to the list. */
export function toRowData(rows: ClassRow[], locale: Locale): ClassRowData[] {
  return rows.map((row) => ({
    sessionId: row.sessionId,
    courseId: Number(row.courseId),
    courseSlug: row.courseSlug,
    courseTitle: row.courseTitle,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    seatsLeft: row.seatsLeft,
    sameDay: row.sameDay,
    price: row.price,
    place: {
      name: row.location.name,
      address: row.location.address,
      city: row.location.city,
      mapsUrl: row.location.mapsUrl,
    },
    href: rowHref(row, locale),
  }))
}

/** The dated classes of one in-person course, with live places (`seats` is keyed by session id). */
export function courseClassRows(
  course: { id: string | number; slug: string; title: string; price: Money },
  sessions: SessionSummary[],
  seats: Record<string, number>,
  locale: Locale,
  now: Date = new Date(),
): ClassRowData[] {
  const { shown } = pickUpcomingSessions(
    [{ course: { ...course, format: "in_person" as const }, sessions }],
    now,
    Number.MAX_SAFE_INTEGER,
  )
  return toRowData(buildClassRows(shown, seats), locale)
}

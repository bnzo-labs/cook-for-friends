import { getAvailableSeats } from "@/modules/commerce"
import { getPublishedCourse, listPublishedCourses } from "@/modules/catalog"
import type { CourseCard } from "@/modules/catalog"
import type { Locale } from "@/modules/_shared"
import {
  buildClassRows,
  pickUpcomingSessions,
  toEntry,
  type ClassRow,
  type CourseWithSessions,
} from "./upcoming-classes"

export interface HomeClasses {
  rows: ClassRow[]
  /** Upcoming classes in all, shown or not. */
  total: number
  /** Published online courses, listed under the dated classes. */
  online: CourseCard[]
}

/**
 * Everything the home class list needs. Seat counts are read per request and
 * never cached: the home page is dynamic, and nothing here is memoised.
 */
export async function loadHomeClasses(locale: Locale, now: Date = new Date()): Promise<HomeClasses> {
  const courses = await listPublishedCourses(locale)
  const inPerson = courses.filter((c) => c.format === "in_person")
  const online = courses.filter((c) => c.format === "online")

  const views = await Promise.all(inPerson.map((c) => getPublishedCourse(c.slug, locale)))
  const entries: CourseWithSessions[] = views.flatMap((v) => (v ? [toEntry(v)] : []))

  const { shown, total } = pickUpcomingSessions(entries, now)
  const left = await Promise.all(shown.map((s) => getAvailableSeats(s.sessionId)))
  const seats: Record<string, number> = Object.fromEntries(shown.map((s, i) => [s.sessionId, left[i] ?? 0]))

  return { rows: buildClassRows(shown, seats), total, online }
}

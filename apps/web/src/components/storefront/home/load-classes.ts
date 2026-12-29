import { getAvailableSeats } from "@/modules/commerce"
import { listPublishedCourses, listSessionsStartingBetween } from "@/modules/catalog"
import type { CourseCard } from "@/modules/catalog"
import type { Locale } from "@/modules/_shared"
import {
  buildClassRows,
  pickUpcomingSessions,
  type ClassRow,
  type CourseWithSessions,
} from "./upcoming-classes"

/** How far ahead the list looks. Longer than any class is planned. */
const AHEAD_DAYS = 730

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
 * Courses and sessions take a fixed number of queries, however many courses there are.
 */
export async function loadHomeClasses(locale: Locale, now: Date = new Date()): Promise<HomeClasses> {
  const until = new Date(now.getTime() + AHEAD_DAYS * 86_400_000)
  const [courses, sessions] = await Promise.all([
    listPublishedCourses(locale),
    listSessionsStartingBetween(now, until),
  ])
  const inPerson = courses.filter((c) => c.format === "in_person")
  const online = courses.filter((c) => c.format === "online")

  const entries: CourseWithSessions[] = inPerson.map((course) => ({
    course,
    sessions: sessions.filter((s) => String(s.courseId) === String(course.id)),
  }))

  const { shown, total } = pickUpcomingSessions(entries, now)
  const left = await Promise.all(shown.map((s) => getAvailableSeats(s.sessionId)))
  const seats: Record<string, number> = Object.fromEntries(shown.map((s, i) => [s.sessionId, left[i] ?? 0]))

  return { rows: buildClassRows(shown, seats), total, online }
}

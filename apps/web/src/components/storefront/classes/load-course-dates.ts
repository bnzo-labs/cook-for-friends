import { getAvailableSeats } from "@/modules/commerce"
import { listSessionsStartingBetween } from "@/modules/catalog"
import type { CourseCard } from "@/modules/catalog"
import { SESSIONS_CHECKED_PER_COURSE, summarizeCourseDates, upcomingOf, type CourseDates } from "./course-dates"

/** How far ahead the list looks. Longer than any class is planned. */
const AHEAD_DAYS = 730

/**
 * For each in-person course: its next class with places left, read per request (never cached).
 * Sessions come in one query; places are counted for the first few upcoming classes of each course.
 * Online courses have no entry.
 */
export async function loadCourseDates(
  courses: Pick<CourseCard, "id" | "format">[],
  now: Date = new Date(),
): Promise<Record<string, CourseDates>> {
  const inPerson = courses.filter((c) => c.format === "in_person")
  if (inPerson.length === 0) return {}
  const sessions = await listSessionsStartingBetween(now, new Date(now.getTime() + AHEAD_DAYS * 86_400_000))

  const perCourse = inPerson.map((course) => ({
    id: String(course.id),
    upcoming: upcomingOf(
      sessions.filter((s) => String(s.courseId) === String(course.id)),
      now,
    ).slice(0, SESSIONS_CHECKED_PER_COURSE),
  }))
  const ids = perCourse.flatMap((c) => c.upcoming.map((s) => String(s.id)))
  const left = await Promise.all(ids.map((id) => getAvailableSeats(id)))
  const seats: Record<string, number> = Object.fromEntries(ids.map((id, i) => [id, left[i] ?? 0]))

  return Object.fromEntries(perCourse.map((c) => [c.id, summarizeCourseDates(c.upcoming, seats, now)]))
}

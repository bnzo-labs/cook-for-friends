import type { CourseCard, CourseView, SessionSummary } from "@/modules/catalog"
import type { Money } from "@/modules/_shared"

/** The home page shows this many classes, then a link to all of them. */
export const HOME_CLASS_LIMIT = 12

/** At or below this many places left, the row says how many are left. */
export const FEW_PLACES = 3

const STUDIO_TZ = "America/Toronto"

/** One in-person course with its dated sessions (what `getPublishedCourse` returns). */
export interface CourseWithSessions {
  course: Pick<CourseCard, "id" | "slug" | "title" | "price" | "format">
  sessions: SessionSummary[]
}

export interface UpcomingSession {
  sessionId: string
  startsAt: string
  courseSlug: string
  courseTitle: string
  price: Money
}

export interface ClassRow extends UpcomingSession {
  /** Places left, live from commerce. 0 when full. */
  seatsLeft: number
  full: boolean
  /** Places left are few enough to say how many. */
  few: boolean
  /** Same studio day as the row above: the date is not repeated. */
  sameDay: boolean
}

/** Studio calendar day ("2026-12-29"), so UTC evening sessions land on the right day in winter and summer. */
export function studioDayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso))
}

/**
 * Upcoming scheduled sessions of in-person courses, soonest first.
 * Past, started, cancelled and completed sessions never pass, even if the
 * caller's query already filtered them. `total` counts all that pass, `shown`
 * the first `limit`.
 */
export function pickUpcomingSessions(
  entries: CourseWithSessions[],
  now: Date,
  limit: number = HOME_CLASS_LIMIT,
): { shown: UpcomingSession[]; total: number } {
  const all: UpcomingSession[] = []
  for (const { course, sessions } of entries) {
    if (course.format !== "in_person") continue
    for (const s of sessions) {
      if (s.status !== "scheduled") continue
      if (new Date(s.startsAt).getTime() <= now.getTime()) continue
      all.push({
        sessionId: String(s.id),
        startsAt: s.startsAt,
        courseSlug: course.slug,
        courseTitle: course.title,
        price: course.price,
      })
    }
  }
  all.sort(
    (a, b) =>
      new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime() ||
      a.courseTitle.localeCompare(b.courseTitle) ||
      a.sessionId.localeCompare(b.sessionId, undefined, { numeric: true }),
  )
  return { shown: all.slice(0, Math.max(0, limit)), total: all.length }
}

/** Adds live places and the same-day flag. `seats` is keyed by session id; a missing id counts as full. */
export function buildClassRows(shown: UpcomingSession[], seats: Record<string, number>): ClassRow[] {
  return shown.map((s, i) => {
    const seatsLeft = Math.max(0, seats[s.sessionId] ?? 0)
    const above = shown[i - 1]
    return {
      ...s,
      seatsLeft,
      full: seatsLeft === 0,
      few: seatsLeft > 0 && seatsLeft <= FEW_PLACES,
      sameDay: above !== undefined && studioDayKey(above.startsAt) === studioDayKey(s.startsAt),
    }
  })
}

/** For the loader: published in-person courses reduced to what the list needs. */
export function toEntry(view: CourseView): CourseWithSessions {
  return { course: view, sessions: view.upcomingSessions }
}

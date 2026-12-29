/** Most dated classes of one course whose places are looked up for the course list. */
export const SESSIONS_CHECKED_PER_COURSE = 12

/** What a course in the list says about its dates. */
export type CourseDates =
  | { kind: "next"; startsAt: string; seatsLeft: number }
  | { kind: "full" }
  | { kind: "none" }

interface DatedSession {
  id: string | number
  startsAt: string
  status: string
}

/** The upcoming scheduled classes of a course, soonest first. Started, cancelled and completed ones never pass. */
export function upcomingOf<T extends DatedSession>(sessions: T[], now: Date): T[] {
  return sessions
    .filter((s) => s.status === "scheduled" && new Date(s.startsAt).getTime() > now.getTime())
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
}

/**
 * The next class with places left; "full" when there are upcoming classes but none has a place;
 * "none" when nothing is planned. `seats` is keyed by session id; a missing id counts as full.
 */
export function summarizeCourseDates(sessions: DatedSession[], seats: Record<string, number>, now: Date): CourseDates {
  const upcoming = upcomingOf(sessions, now)
  if (upcoming.length === 0) return { kind: "none" }
  for (const s of upcoming) {
    const left = seats[String(s.id)] ?? 0
    if (left > 0) return { kind: "next", startsAt: s.startsAt, seatsLeft: left }
  }
  return { kind: "full" }
}

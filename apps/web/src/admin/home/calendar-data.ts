/**
 * Calendar data: every class in a date range with confirmed seats, in a fixed number of
 * queries (one for classes, one for confirmed seats), however many classes there are.
 * Runs through the Payload local API with the signed-in person's permissions (`req`).
 */
import type { BasePayload, PayloadRequest } from "payload"

import { dayKeyOf } from "./week"

export type Finder = Pick<BasePayload, "find">

export type ContentLocale = "fr" | "en"

export type CalendarClass = {
  id: number
  courseTitle: string
  startsAt: string
  /** Montréal calendar day of `startsAt`. */
  day: string
  capacity: number
  /** Confirmed seats only, the same rule as the class's attendee list. */
  confirmed: number
  cancelled: boolean
}

export type SessionDoc = {
  id: number
  startsAt: string
  capacity?: number | null
  status?: "scheduled" | "cancelled" | "completed" | null
  course?: number | { title?: string | null } | null
}

/** Admin language → content language to try first. The other one is the fallback. */
export function contentLocale(lang: string): ContentLocale {
  return lang === "en" ? "en" : "fr"
}

export const fallbackLocaleOf = (locale: ContentLocale): ContentLocale => (locale === "fr" ? "en" : "fr")

export function courseTitleOf(course: SessionDoc["course"]): string {
  return typeof course === "object" && course !== null && course.title ? course.title : "—"
}

/** Number of confirmed seats per class id, in one query. */
export async function countConfirmed(
  payload: Finder,
  ids: number[],
  req?: PayloadRequest,
): Promise<Map<number, number>> {
  const counts = new Map<number, number>()
  if (ids.length === 0) return counts
  const { docs } = await payload.find({
    collection: "enrollments",
    where: { and: [{ session: { in: ids } }, { status: { equals: "confirmed" } }] },
    select: { session: true },
    depth: 0,
    pagination: false,
    overrideAccess: !req,
    req,
  })
  for (const doc of docs as unknown as { session: number | { id: number } }[]) {
    const id = typeof doc.session === "object" ? doc.session.id : doc.session
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

export function toCalendarClass(doc: SessionDoc, confirmed: number): CalendarClass {
  return {
    id: doc.id,
    courseTitle: courseTitleOf(doc.course),
    startsAt: doc.startsAt,
    day: dayKeyOf(doc.startsAt),
    capacity: doc.capacity ?? 0,
    confirmed,
    cancelled: doc.status === "cancelled",
  }
}

/** All classes starting in [from, to), earliest first. Two queries. */
export async function fetchCalendarClasses(
  payload: Finder,
  range: { from: Date; to: Date },
  lang: string,
  req?: PayloadRequest,
): Promise<CalendarClass[]> {
  const locale = contentLocale(lang)
  const { docs } = await payload.find({
    collection: "sessions",
    where: {
      and: [
        { startsAt: { greater_than_equal: range.from.toISOString() } },
        { startsAt: { less_than: range.to.toISOString() } },
      ],
    },
    select: { startsAt: true, capacity: true, status: true, course: true },
    populate: { courses: { title: true } },
    sort: "startsAt",
    depth: 1,
    pagination: false,
    locale,
    fallbackLocale: fallbackLocaleOf(locale),
    overrideAccess: !req,
    req,
  })
  const sessions = docs as unknown as SessionDoc[]
  const counts = await countConfirmed(payload, sessions.map((s) => s.id), req)
  return sessions.map((s) => toCalendarClass(s, counts.get(s.id) ?? 0))
}

/** Group classes by Montréal day. */
export function groupByDay(classes: CalendarClass[]): Map<string, CalendarClass[]> {
  const byDay = new Map<string, CalendarClass[]>()
  for (const c of classes) byDay.set(c.day, [...(byDay.get(c.day) ?? []), c])
  return byDay
}

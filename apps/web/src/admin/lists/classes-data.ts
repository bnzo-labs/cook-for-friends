/**
 * Data for the Classes list, in a fixed number of queries however many classes there are:
 * upcoming classes, the page of past or cancelled classes, two counts, confirmed seats
 * and waiting people for every class shown. Read with the signed-in person's permissions.
 * Upcoming classes are loaded whole (a few dozen at most) so the "slow" and "waiting"
 * filters, their counts and their order cover every class, not one page.
 */
import type { BasePayload, PayloadRequest } from "payload"

import { contentLocale, countConfirmed, courseTitleOf, fallbackLocaleOf, type SessionDoc } from "../home/calendar-data"
import {
  filterUpcoming,
  toClassRow,
  upcomingFrom,
  type ClassFilter,
  type ClassRow,
} from "./class-rules"
import { PAGE_SIZE, pagingOf, slicePage, type Paging } from "./list-params"

export type Source = Pick<BasePayload, "find" | "count">

export type ClassList = {
  rows: ClassRow[]
  paging: Paging
  counts: Record<ClassFilter, number>
}

const toDoc = (d: SessionDoc) => ({
  id: d.id,
  startsAt: d.startsAt,
  capacity: d.capacity ?? 0,
  cancelled: d.status === "cancelled",
  completed: d.status === "completed",
  courseTitle: courseTitleOf(d.course),
})

const SELECT = { startsAt: true, capacity: true, status: true, course: true } as const

/** People still on the list (waiting or emailed) per class id, one query. */
export async function countWaiting(payload: Source, ids: number[], req: PayloadRequest): Promise<Map<number, number>> {
  const counts = new Map<number, number>()
  if (ids.length === 0) return counts
  const { docs } = await payload.find({
    collection: "waitlist-entries",
    where: { and: [{ session: { in: ids } }, { status: { in: ["waiting", "notified"] } }] },
    select: { session: true },
    depth: 0,
    pagination: false,
    overrideAccess: false,
    req,
  })
  for (const d of docs as unknown as { session: number | { id: number } }[]) {
    const id = typeof d.session === "object" ? d.session.id : d.session
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

export async function loadClassList(
  payload: Source,
  req: PayloadRequest,
  input: { filter: ClassFilter; page: number; lang: string; now?: Date },
): Promise<ClassList> {
  const now = input.now ?? new Date()
  const from = upcomingFrom(now).toISOString()
  const locale = contentLocale(input.lang)
  const read = { locale, fallbackLocale: fallbackLocaleOf(locale), overrideAccess: false, req } as const
  const notCancelled = { status: { not_equals: "cancelled" } }
  const completed = { status: { equals: "completed" } }
  // A class marked completed is past from that moment, even before midnight.
  const wherePast = { and: [notCancelled, { or: [{ startsAt: { less_than: from } }, completed] }] }
  const whereCancelled = { status: { equals: "cancelled" } }
  const paged = input.filter === "past" || input.filter === "cancelled"

  const [upcoming, pastCount, cancelledCount] = await Promise.all([
    payload.find({
      collection: "sessions",
      where: { and: [{ startsAt: { greater_than_equal: from } }, notCancelled, { status: { not_equals: "completed" } }] },
      select: SELECT,
      populate: { courses: { title: true } },
      sort: "startsAt",
      depth: 1,
      pagination: false,
      ...read,
    }),
    payload.count({ collection: "sessions", where: wherePast, overrideAccess: false, req }),
    payload.count({ collection: "sessions", where: whereCancelled, overrideAccess: false, req }),
  ])

  const dbTotal = input.filter === "past" ? pastCount.totalDocs : cancelledCount.totalDocs
  const dbPaging = pagingOf(dbTotal, input.page)

  // Past: latest first. Cancelled: latest first too, so a class cancelled for next week is on top.
  const pageDocs = paged
    ? (
        await payload.find({
          collection: "sessions",
          where: input.filter === "past" ? wherePast : whereCancelled,
          select: SELECT,
          populate: { courses: { title: true } },
          sort: ["-startsAt", "-id"],
          depth: 1,
          limit: PAGE_SIZE,
          page: dbPaging.page,
          ...read,
        })
      ).docs
    : []

  const upcomingDocs = (upcoming.docs as unknown as SessionDoc[]).map(toDoc)
  const shown = paged ? (pageDocs as unknown as SessionDoc[]).map(toDoc) : upcomingDocs
  const ids = Array.from(new Set([...upcomingDocs, ...shown].map((d) => d.id)))
  const [confirmed, waiting] = await Promise.all([countConfirmed(payload, ids, req), countWaiting(payload, ids, req)])
  const build = (d: (typeof shown)[number]) => toClassRow(d, confirmed.get(d.id) ?? 0, waiting.get(d.id) ?? 0, now)
  const upcomingRows = upcomingDocs.map(build)

  const counts: Record<ClassFilter, number> = {
    upcoming: upcomingRows.length,
    slow: filterUpcoming(upcomingRows, "slow").length,
    waiting: filterUpcoming(upcomingRows, "waiting").length,
    past: pastCount.totalDocs,
    cancelled: cancelledCount.totalDocs,
  }
  if (paged) return { rows: shown.map(build), paging: dbPaging, counts }
  const matching = filterUpcoming(upcomingRows, input.filter as "upcoming" | "slow" | "waiting")
  const paging = pagingOf(matching.length, input.page)
  return { rows: slicePage(matching, paging), paging, counts }
}

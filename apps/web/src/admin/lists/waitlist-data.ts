/**
 * Data for the Waitlist list. Constant number of queries: three counts, the entries
 * (with their class, course and customer in the same query) and confirmed seats.
 * "Waiting" is the one filter that sorts by the class's date, which the database cannot
 * do across a relationship here, so it loads every waiting entry for an upcoming class
 * and sorts and pages them in memory. "Emailed" and "All" page in the database.
 */
import type { PayloadRequest, Where } from "payload"

import { contentLocale, countConfirmed, courseTitleOf, fallbackLocaleOf, type SessionDoc } from "../home/calendar-data"
import { dayKeyOf } from "../home/week"
import { upcomingFrom } from "./class-rules"
import { PAGE_SIZE, pagingOf, slicePage, type Paging } from "./list-params"
import type { Source } from "./classes-data"

export const WAITLIST_FILTERS = ["waiting", "notified", "all"] as const
export type WaitlistFilter = (typeof WAITLIST_FILTERS)[number]
export type EntryStatus = "waiting" | "notified" | "converted" | "expired" | "removed"

export type WaitlistRow = {
  id: number
  email: string
  /** Empty when the entry has no customer or the customer has no name. */
  name: string
  classId: number
  courseTitle: string
  startsAt: string
  day: string
  /** Montréal day the entry was made. */
  since: string
  left: number
  status: EntryStatus
}

export type WaitlistList = { rows: WaitlistRow[]; paging: Paging; counts: Record<WaitlistFilter, number> }

type EntryDoc = {
  id: number
  email?: string | null
  status?: EntryStatus | null
  createdAt: string
  session?: number | (SessionDoc & { id: number }) | null
  customer?: number | { firstName?: string | null; lastName?: string | null } | null
}

const nameOf = (c: EntryDoc["customer"]): string =>
  typeof c === "object" && c !== null ? [c.firstName, c.lastName].filter(Boolean).join(" ") : ""

export function toWaitlistRow(e: EntryDoc, confirmed: Map<number, number>): WaitlistRow | null {
  const s = e.session
  if (typeof s !== "object" || s === null) return null
  return {
    id: e.id,
    email: e.email ?? "",
    name: nameOf(e.customer),
    classId: s.id,
    courseTitle: courseTitleOf(s.course),
    startsAt: s.startsAt,
    day: dayKeyOf(s.startsAt),
    since: dayKeyOf(e.createdAt),
    left: Math.max(0, (s.capacity ?? 0) - (confirmed.get(s.id) ?? 0)),
    status: e.status ?? "waiting",
  }
}

/** Soonest class first, then the oldest entry. Rows arrive oldest first and the sort is stable. */
export function sortWaiting(rows: readonly WaitlistRow[]): WaitlistRow[] {
  return rows.slice().sort((a, b) => a.startsAt.localeCompare(b.startsAt))
}

export async function loadWaitlist(
  payload: Source,
  req: PayloadRequest,
  input: { filter: WaitlistFilter; page: number; lang: string; now?: Date },
): Promise<WaitlistList> {
  const from = upcomingFrom(input.now ?? new Date()).toISOString()
  const locale = contentLocale(input.lang)
  const read = { locale, fallbackLocale: fallbackLocaleOf(locale), overrideAccess: false, req } as const
  const whereWaiting: Where = {
    and: [
      { status: { equals: "waiting" } },
      { "session.startsAt": { greater_than_equal: from } },
      { "session.status": { not_equals: "cancelled" } },
    ],
  }
  const whereNotified: Where = { status: { equals: "notified" } }
  const count = (where?: Where) => payload.count({ collection: "waitlist-entries", ...(where ? { where } : {}), overrideAccess: false, req })
  const [waitingN, notifiedN, allN] = await Promise.all([count(whereWaiting), count(whereNotified), count()])
  const counts: Record<WaitlistFilter, number> = { waiting: waitingN.totalDocs, notified: notifiedN.totalDocs, all: allN.totalDocs }

  const paging = pagingOf(counts[input.filter], input.page)
  const inMemory = input.filter === "waiting"
  const found = await payload.find({
    collection: "waitlist-entries",
    ...(input.filter === "waiting" ? { where: whereWaiting } : input.filter === "notified" ? { where: whereNotified } : {}),
    select: { email: true, status: true, createdAt: true, session: true, customer: true },
    populate: {
      sessions: { startsAt: true, capacity: true, status: true, course: true },
      courses: { title: true },
      customers: { firstName: true, lastName: true },
    },
    // The id settles entries made at the same moment, so none repeats or disappears between pages.
    sort: inMemory ? ["createdAt", "id"] : ["-createdAt", "-id"],
    depth: 2,
    ...(inMemory ? { pagination: false as const } : { limit: PAGE_SIZE, page: paging.page }),
    ...read,
  })
  const docs = found.docs as unknown as EntryDoc[]
  const ids = Array.from(new Set(docs.map((d) => (typeof d.session === "object" && d.session ? d.session.id : null)).filter((n): n is number => n !== null)))
  const confirmed = await countConfirmed(payload, ids, req)
  const rows = docs.map((d) => toWaitlistRow(d, confirmed)).filter((r): r is WaitlistRow => r !== null)
  return inMemory ? { rows: slicePage(sortWaiting(rows), paging), paging, counts } : { rows, paging, counts }
}

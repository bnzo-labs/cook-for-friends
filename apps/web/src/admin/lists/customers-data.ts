/**
 * Data for the Customers list and the customer panel, read with the signed-in person's permissions.
 *
 * List: four queries however many customers there are. Upcoming confirmed seats, waiting entries
 * for upcoming classes and a narrow projection of every customer (email, name, phone) are read
 * together; then the orders of the 50 customers on the page. Payload cannot sort names without
 * regard to capitals and accents, nor match emails ignoring capitals, so the filters, the three
 * counts, the sort and the page are made here over that projection, which covers every customer.
 *
 * Panel: the customer, their upcoming seats, their waiting entries and their latest orders.
 */
import type { PayloadRequest, Where } from "payload"

import { contentLocale, courseTitleOf, fallbackLocaleOf, type SessionDoc } from "../home/calendar-data"
import { isNotFound } from "../home/panel-data"
import { dayKeyOf } from "../home/week"
import { upcomingFrom } from "./class-rules"
import type { Source } from "./classes-data"
import {
  filterPeople,
  nextClassByCustomer,
  waitingIds,
  type CustomerFilter,
  type NextClass,
  type WaitEntry,
} from "./customer-rules"
import { PAGE_SIZE, pagingOf, slicePage, type Paging } from "./list-params"
import { fullName } from "./orders-data"
import { keptAfterRefunds, refundedTotal, statusWordOf, type OrderStatusWord } from "./order-rules"

export type CustomerRow = {
  id: number
  /** Empty when the customer has no name. */
  name: string
  email: string
  phone: string
  orders: number
  next: NextClass | null
}

export type CustomerList = { rows: CustomerRow[]; paging: Paging; counts: Record<CustomerFilter, number> }

type PersonDoc = { id: number; email?: string | null; firstName?: string | null; lastName?: string | null; phone?: string | null; dietaryNotes?: string | null }
type ClassRef = number | (SessionDoc & { id: number }) | null | undefined

const idOf = (v: number | { id: number } | null | undefined): number | null => (typeof v === "object" && v !== null ? v.id : typeof v === "number" ? v : null)

/** The same rule as the Classes list: starts today (Montréal) or later, not cancelled, not completed. */
export function upcomingClassWhere(from: string, path = "session"): Where[] {
  return [
    { [`${path}.startsAt`]: { greater_than_equal: from } },
    { [`${path}.status`]: { not_equals: "cancelled" } },
    { [`${path}.status`]: { not_equals: "completed" } },
  ]
}

const classOf = (s: ClassRef): NextClass | null =>
  typeof s === "object" && s !== null && s.startsAt
    ? { classId: s.id, courseTitle: courseTitleOf(s.course), startsAt: s.startsAt, day: dayKeyOf(s.startsAt) }
    : null

type SeatDoc = { customer?: number | { id: number } | null; session?: ClassRef }
type EntryDoc = { email?: string | null; status?: string | null; customer?: number | { id: number } | null; session?: ClassRef }

// Seats and entries also point to a customer: take only the email of it, the id comes anyway.
const SESSION_POPULATE = { sessions: { startsAt: true, status: true, course: true }, courses: { title: true }, customers: { email: true } } as const

export async function loadCustomers(
  payload: Source,
  req: PayloadRequest,
  input: { filter: CustomerFilter; page: number; lang: string; now?: Date },
): Promise<CustomerList> {
  const from = upcomingFrom(input.now ?? new Date()).toISOString()
  const locale = contentLocale(input.lang)
  const read = { locale, fallbackLocale: fallbackLocaleOf(locale), overrideAccess: false, req } as const

  const [seats, entries, people] = await Promise.all([
    payload.find({
      collection: "enrollments",
      where: { and: [{ status: { equals: "confirmed" } }, ...upcomingClassWhere(from)] },
      select: { customer: true, session: true },
      populate: SESSION_POPULATE,
      depth: 2,
      pagination: false,
      ...read,
    }),
    payload.find({
      collection: "waitlist-entries",
      where: { and: [{ status: { in: ["waiting", "notified"] } }, ...upcomingClassWhere(from)] },
      select: { customer: true, email: true },
      depth: 0,
      pagination: false,
      overrideAccess: false,
      req,
    }),
    payload.find({
      collection: "customers",
      select: { email: true, firstName: true, lastName: true, phone: true },
      depth: 0,
      pagination: false,
      overrideAccess: false,
      req,
    }),
  ])

  const next = nextClassByCustomer(
    (seats.docs as unknown as SeatDoc[]).flatMap((d) => {
      const customerId = idOf(d.customer)
      const cls = classOf(d.session)
      return customerId !== null && cls ? [{ customerId, cls }] : []
    }),
  )
  const base = (people.docs as unknown as PersonDoc[]).map((p) => ({
    id: p.id,
    name: fullName(p),
    email: p.email ?? "",
    phone: p.phone?.trim() ?? "",
  }))
  const waitEntries: WaitEntry[] = (entries.docs as unknown as EntryDoc[]).map((e) => ({ customerId: idOf(e.customer), email: e.email ?? "" }))
  const { rows: sorted, counts } = filterPeople(base, new Set(next.keys()), waitingIds(base, waitEntries), input.filter)

  const paging = pagingOf(sorted.length, input.page)
  const page = slicePage(sorted, paging)
  const orders = await orderCounts(payload, req, page.map((p) => p.id))
  return { rows: page.map((p) => ({ ...p, orders: orders.get(p.id) ?? 0, next: next.get(p.id) ?? null })), paging, counts }
}

/** Orders per customer for the customers on the page: one query. */
async function orderCounts(payload: Source, req: PayloadRequest, ids: number[]): Promise<Map<number, number>> {
  const counts = new Map<number, number>()
  if (ids.length === 0) return counts
  const { docs } = await payload.find({
    collection: "orders",
    where: { customer: { in: ids } },
    select: { customer: true },
    depth: 0,
    pagination: false,
    overrideAccess: false,
    req,
  })
  for (const d of docs as unknown as { customer?: number | { id: number } | null }[]) {
    const id = idOf(d.customer)
    if (id !== null) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

/* ── The customer panel ───────────────────────────────────────────── */

export const PANEL_ORDERS = 20

export type ComingLine = NextClass & { seats: number }
export type WaitingLine = NextClass & { status: "waiting" | "notified" }
export type OrderLine = { id: number; number: string; bought: string; total: number; status: OrderStatusWord; refunded: number; kept: number; day: string }

export type CustomerPanelData = {
  id: number
  name: string
  email: string
  phone: string
  dietary: string
  coming: ComingLine[]
  waiting: WaitingLine[]
  /** The latest orders, newest first, at most `PANEL_ORDERS`. */
  orders: OrderLine[]
  orderCount: number
}

type OrderDoc = {
  id: number
  number?: string | null
  status?: string | null
  total?: number | null
  paidAt?: string | null
  createdAt: string
  items?: { course?: unknown }[] | null
  refunds?: { amount?: number | null }[] | null
}

/** Seats of one customer grouped by class, soonest class first. A guest with two seats in a class has one line. */
export function groupComing(seats: readonly SeatDoc[]): ComingLine[] {
  const byClass = new Map<number, ComingLine>()
  for (const s of seats) {
    const cls = classOf(s.session)
    if (!cls) continue
    const have = byClass.get(cls.classId)
    byClass.set(cls.classId, have ? { ...have, seats: have.seats + 1 } : { ...cls, seats: 1 })
  }
  return Array.from(byClass.values()).sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.classId - b.classId)
}

export function toWaitingLines(entries: readonly EntryDoc[]): WaitingLine[] {
  return entries
    .flatMap((e) => {
      const cls = classOf(e.session)
      return cls ? [{ ...cls, status: e.status === "notified" ? ("notified" as const) : ("waiting" as const) }] : []
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.classId - b.classId)
}

export function toOrderLine(o: OrderDoc): OrderLine {
  const titles = (o.items ?? []).map((i) => courseTitleOf(i.course as never)).filter((t) => t !== "—")
  const refunds = o.refunds ?? []
  const total = o.total ?? 0
  return {
    id: o.id,
    number: o.number ?? `#${o.id}`,
    bought: titles.length ? Array.from(new Set(titles)).join(", ") : "—",
    total,
    status: statusWordOf(o.status),
    refunded: refundedTotal(refunds),
    kept: keptAfterRefunds(total, refunds),
    day: dayKeyOf(o.paidAt || o.createdAt),
  }
}

/** The customer for the panel, or null when they do not exist or cannot be read. Any other failure throws. */
export async function loadCustomerPanel(req: PayloadRequest, id: number, lang: string, now: Date = new Date()): Promise<CustomerPanelData | null> {
  const locale = contentLocale(lang)
  const read = { locale, fallbackLocale: fallbackLocaleOf(locale), overrideAccess: false, req } as const
  const doc = (await req.payload
    .findByID({ collection: "customers", id, depth: 0, overrideAccess: false, req })
    .catch((e: unknown) => {
      if (isNotFound(e)) return null
      throw e
    })) as unknown as PersonDoc | null
  if (!doc) return null

  const from = upcomingFrom(now).toISOString()
  const email = (doc.email ?? "").trim().toLowerCase()
  const [seats, entries, orders] = await Promise.all([
    req.payload.find({
      collection: "enrollments",
      where: { and: [{ customer: { equals: id } }, { status: { equals: "confirmed" } }, ...upcomingClassWhere(from)] },
      select: { session: true },
      populate: SESSION_POPULATE,
      depth: 2,
      pagination: false,
      ...read,
    }),
    req.payload.find({
      collection: "waitlist-entries",
      where: {
        and: [
          { status: { in: ["waiting", "notified"] } },
          ...upcomingClassWhere(from),
          { or: [{ customer: { equals: id } }, ...(email ? [{ email: { equals: email } }] : [])] },
        ],
      },
      select: { session: true, status: true },
      populate: SESSION_POPULATE,
      depth: 2,
      pagination: false,
      ...read,
    }),
    req.payload.find({
      collection: "orders",
      where: { customer: { equals: id } },
      select: { number: true, status: true, total: true, paidAt: true, createdAt: true, items: true, refunds: true },
      populate: { courses: { title: true } },
      sort: ["-createdAt", "-id"],
      depth: 1,
      limit: PANEL_ORDERS,
      ...read,
    }),
  ])
  return {
    id,
    name: fullName(doc),
    email: doc.email ?? "",
    phone: doc.phone?.trim() ?? "",
    dietary: doc.dietaryNotes?.trim() ?? "",
    coming: groupComing(seats.docs as unknown as SeatDoc[]),
    waiting: toWaitingLines(entries.docs as unknown as EntryDoc[]),
    orders: (orders.docs as unknown as OrderDoc[]).map(toOrderLine),
    orderCount: orders.totalDocs,
  }
}

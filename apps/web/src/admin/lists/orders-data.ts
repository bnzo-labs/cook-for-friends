/**
 * Data for the Orders list and the order panel, read with the signed-in person's permissions.
 * List: three counts and one page of orders, with each order's customer, course and class in the
 * same query, so the number of queries does not depend on the number of rows. Filtering, counting,
 * sorting and paging happen in the database and cover every order.
 * Panel: the order and its seats, two queries.
 */
import type { PayloadRequest, Where } from "payload"

import { contentLocale, fallbackLocaleOf } from "../home/calendar-data"
import { isNotFound } from "../home/panel-data"
import { dayKeyOf } from "../home/week"
import type { Source } from "./classes-data"
import { PAGE_SIZE, pagingOf, type Paging } from "./list-params"
import { boughtOf, keptAfterRefunds, orderedAt, statusesOf, statusWordOf, type OrderFilter, type OrderStatusWord, type Refund } from "./order-rules"

type CustomerDoc = { id: number; email?: string | null; firstName?: string | null; lastName?: string | null; phone?: string | null }
type SessionRef = number | { id: number; startsAt?: string | null }
type CourseRef = number | { id?: number; title?: string | null } | null | undefined

type OrderDoc = {
  id: number
  number?: string | null
  email?: string | null
  status?: string | null
  total?: number | null
  paidAt?: string | null
  createdAt: string
  customer?: number | CustomerDoc | null
  items?: { course?: CourseRef; session?: SessionRef | null; quantity?: number | null; description?: string | null }[] | null
  refunds?: { amount?: number | null; at?: string | null }[] | null
  invoicePdfUrl?: string | null
}

export const fullName = (c: { firstName?: string | null; lastName?: string | null } | null | undefined): string =>
  c ? [c.firstName, c.lastName].map((p) => p?.trim()).filter(Boolean).join(" ") : ""

const customerOf = (o: OrderDoc): CustomerDoc | null => (typeof o.customer === "object" && o.customer !== null ? o.customer : null)

export type OrderRow = {
  id: number
  number: string
  /** Empty when the order has no customer or the customer has no name. */
  name: string
  email: string
  bought: string
  /** The class of an in-person order. Online orders have none. */
  classId: number | null
  classDay: string | null
  seats: number | null
  total: number
  status: OrderStatusWord
  /** Montréal day of the payment, or of the creation when the order isn't paid. */
  orderedDay: string
}

export type OrderList = { rows: OrderRow[]; paging: Paging; counts: Record<OrderFilter, number> }

const classOf = (o: OrderDoc): { id: number; startsAt: string | null } | null => {
  for (const item of o.items ?? []) {
    const s = item.session
    if (s === null || s === undefined) continue
    return typeof s === "object" ? { id: s.id, startsAt: s.startsAt ?? null } : { id: s, startsAt: null }
  }
  return null
}

/** `seatCount` is the number of real seats (enrollments) of the order, in any state. */
export function toOrderRow(o: OrderDoc, seatCount = 0): OrderRow {
  const cls = classOf(o)
  const c = customerOf(o)
  return {
    id: o.id,
    number: o.number ?? `#${o.id}`,
    name: fullName(c),
    email: o.email ?? c?.email ?? "",
    bought: boughtOf(o.items),
    classId: cls?.id ?? null,
    classDay: cls?.startsAt ? dayKeyOf(cls.startsAt) : null,
    seats: cls ? seatCount : null,
    total: o.total ?? 0,
    status: statusWordOf(o.status),
    orderedDay: dayKeyOf(orderedAt(o)),
  }
}

const whereOf = (filter: OrderFilter): Where | undefined => {
  const statuses = statusesOf(filter)
  return statuses ? { status: { in: statuses } } : undefined
}

export async function loadOrders(payload: Source, req: PayloadRequest, input: { filter: OrderFilter; page: number; lang: string }): Promise<OrderList> {
  const locale = contentLocale(input.lang)
  const count = (filter: OrderFilter) => {
    const where = whereOf(filter)
    return payload.count({ collection: "orders", ...(where ? { where } : {}), overrideAccess: false, req })
  }
  const [all, paid, refunded] = await Promise.all([count("all"), count("paid"), count("refunded")])
  const counts: Record<OrderFilter, number> = { all: all.totalDocs, paid: paid.totalDocs, refunded: refunded.totalDocs }
  const paging = pagingOf(counts[input.filter], input.page)
  if (counts[input.filter] === 0) return { rows: [], paging, counts }

  const where = whereOf(input.filter)
  const found = await payload.find({
    collection: "orders",
    ...(where ? { where } : {}),
    select: { number: true, email: true, status: true, total: true, paidAt: true, createdAt: true, customer: true, items: true },
    populate: { customers: { firstName: true, lastName: true, email: true }, courses: { title: true }, sessions: { startsAt: true } },
    // The id settles orders made at the same moment, so none repeats or disappears between pages.
    sort: ["-createdAt", "-id"],
    depth: 1,
    limit: PAGE_SIZE,
    page: paging.page,
    locale,
    fallbackLocale: fallbackLocaleOf(locale),
    overrideAccess: false,
    req,
  })
  const docs = found.docs as unknown as OrderDoc[]
  const seats = await seatCounts(payload, req, docs.filter((o) => classOf(o) !== null).map((o) => o.id))
  return { rows: docs.map((o) => toOrderRow(o, seats.get(o.id) ?? 0)), paging, counts }
}

/** Real seats per order for the orders on the page: one query. Cancelled and refunded seats count. */
async function seatCounts(payload: Source, req: PayloadRequest, ids: number[]): Promise<Map<number, number>> {
  const counts = new Map<number, number>()
  if (ids.length === 0) return counts
  const { docs } = await payload.find({
    collection: "enrollments",
    where: { order: { in: ids } },
    select: { order: true },
    depth: 0,
    pagination: false,
    overrideAccess: false,
    req,
  })
  for (const d of docs as unknown as { order?: number | { id: number } | null }[]) {
    const id = typeof d.order === "object" && d.order !== null ? d.order.id : d.order
    if (typeof id === "number") counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

/* ── The order panel ──────────────────────────────────────────────── */

export type SeatLine = { name: string; status: "confirmed" | "cancelled" | "refunded" }

export type OrderPanelData = {
  id: number
  number: string
  total: number
  status: OrderStatusWord
  email: string
  customer: { id: number; name: string; email: string; phone: string } | null
  bought: string
  classId: number | null
  startsAt: string | null
  day: string | null
  quantity: number | null
  seats: SeatLine[]
  refunds: (Refund & { day: string })[]
  kept: number
  /** Only an https link. Empty when the order has no receipt. */
  receiptUrl: string
  orderedDay: string
}

type SeatDoc = {
  status?: string | null
  attendeeIndex?: number | null
  attendeeName?: string | null
  customer?: number | CustomerDoc | null
}

const seatStatus = (s: string | null | undefined): SeatLine["status"] => (s === "cancelled" || s === "refunded" ? s : "confirmed")

export function toSeatLines(docs: readonly SeatDoc[]): SeatLine[] {
  return docs
    .slice()
    .sort((a, b) => (a.attendeeIndex ?? 0) - (b.attendeeIndex ?? 0))
    .map((d) => {
      const c = typeof d.customer === "object" && d.customer !== null ? d.customer : null
      return { name: d.attendeeName?.trim() || fullName(c) || c?.email || "", status: seatStatus(d.status) }
    })
}

export const safeReceipt = (url: string | null | undefined): string => (typeof url === "string" && /^https:\/\//i.test(url.trim()) ? url.trim() : "")

export function toOrderPanel(o: OrderDoc, seats: SeatLine[]): OrderPanelData {
  const row = toOrderRow(o, seats.length)
  const cls = classOf(o)
  const c = customerOf(o)
  const refunds = (o.refunds ?? [])
    .filter((r): r is { amount: number; at: string } => typeof r.amount === "number" && typeof r.at === "string")
    .map((r) => ({ amount: r.amount, at: r.at, day: dayKeyOf(r.at) }))
    .sort((a, b) => a.at.localeCompare(b.at))
  return {
    id: o.id,
    number: row.number,
    total: row.total,
    status: row.status,
    email: row.email,
    customer: c ? { id: c.id, name: fullName(c), email: c.email ?? row.email, phone: c.phone?.trim() ?? "" } : null,
    bought: row.bought,
    classId: cls?.id ?? null,
    startsAt: cls?.startsAt ?? null,
    day: row.classDay,
    quantity: row.seats,
    seats,
    refunds,
    kept: keptAfterRefunds(row.total, refunds),
    receiptUrl: safeReceipt(o.invoicePdfUrl),
    orderedDay: row.orderedDay,
  }
}

/** The order for the panel, or null when it does not exist or cannot be read. Any other failure throws. */
export async function loadOrderPanel(req: PayloadRequest, id: number, lang: string): Promise<OrderPanelData | null> {
  const locale = contentLocale(lang)
  const read = { locale, fallbackLocale: fallbackLocaleOf(locale), overrideAccess: false, req } as const
  const doc = (await req.payload
    .findByID({ collection: "orders", id, depth: 1, ...read })
    .catch((e: unknown) => {
      if (isNotFound(e)) return null
      throw e
    })) as unknown as OrderDoc | null
  if (!doc) return null
  const seats = await req.payload.find({
    collection: "enrollments",
    where: { order: { equals: id } },
    select: { status: true, attendeeIndex: true, attendeeName: true, customer: true },
    populate: { customers: { firstName: true, lastName: true, email: true } },
    sort: ["attendeeIndex", "id"],
    depth: 1,
    pagination: false,
    ...read,
  })
  return toOrderPanel(doc, toSeatLines(seats.docs as unknown as SeatDoc[]))
}

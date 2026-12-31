/**
 * "Needs you": what applies right now, most urgent first.
 * 1. a refund that did not go through, 2. a class with free seats and people waiting,
 * 3. a published course that cannot be bought (Stripe sync failed), 4. comments to approve.
 * Each source is read on its own and with the signed-in person's permissions: a source
 * they cannot read, or one that fails, is left out and never hides the others.
 */
import { sql } from "@payloadcms/db-postgres/drizzle"
import type { PayloadRequest } from "payload"

import {
  contentLocale,
  courseTitleOf,
  fallbackLocaleOf,
  type Finder,
  type SessionDoc,
} from "./calendar-data"

export type NeedItem =
  | { kind: "refund"; enrollmentId: number; orderNumber: string }
  | { kind: "refunds"; count: number }
  | { kind: "waitlist"; classId: number; courseTitle: string; startsAt: string; waiting: number; free: number }
  | { kind: "waitlistRest"; count: number }
  | { kind: "stripe"; courseId: number; title: string }
  | { kind: "stripes"; count: number }
  | { kind: "comments"; count: number }

const idOf = (v: number | { id: number }): number => (typeof v === "object" ? v.id : v)

/**
 * A seat whose cancellation committed but whose Stripe refund never got requested.
 * Same rule as `isPendingRefund` in the scheduling module (not exported from its index).
 */
export function isPendingRefund(e: {
  status: string
  cancellationOutcome?: string | null
  cancellationAmount?: number | null
  refundedAmount: number
}): boolean {
  return (
    e.status === "cancelled" &&
    e.cancellationOutcome === "refund" &&
    e.refundedAmount === 0 &&
    (e.cancellationAmount === null || e.cancellationAmount === undefined || e.cancellationAmount > 0)
  )
}

type EnrollmentDoc = {
  id: number
  status: string
  cancellationOutcome?: string | null
  cancellationAmount?: number | null
  order?: number | { number?: string | null; refunds?: { amount?: number | null; enrollment?: number | { id: number } | null }[] | null } | null
}

/** Money already refunded for one seat: Σ of the order's refunds linked to it. */
export function refundedFor(order: EnrollmentDoc["order"], enrollmentId: number): number {
  if (typeof order !== "object" || order === null) return 0
  return (order.refunds ?? [])
    .filter((r) => r.enrollment !== null && r.enrollment !== undefined && idOf(r.enrollment) === enrollmentId)
    .reduce((sum, r) => sum + Number(r.amount ?? 0), 0)
}

async function refundItems(payload: Finder, req: PayloadRequest): Promise<NeedItem[]> {
  // Refunds belong to an order, but only refunds linked to this particular seat settle it.
  // Limit the access-controlled Payload read to outstanding IDs, including older cancellations.
  const { rows } = await req.payload.db.drizzle.execute(sql`
    SELECT e.id FROM enrollments e
    WHERE e.status = 'cancelled' AND e.cancellation_outcome = 'refund'
      AND (e.cancellation_amount IS NULL OR e.cancellation_amount > 0)
      AND COALESCE((SELECT SUM(r.amount) FROM orders_refunds r
        WHERE r._parent_id = e.order_id AND r.enrollment_id = e.id), 0) = 0
  `)
  if (!rows.length) return []
  const { docs } = await payload.find({
    collection: "enrollments",
    where: { and: [{ id: { in: rows.map(row => Number(row.id)) } }, { status: { equals: "cancelled" } }, { cancellationOutcome: { equals: "refund" } }] },
    select: { status: true, cancellationOutcome: true, cancellationAmount: true, order: true },
    populate: { orders: { number: true, refunds: true } },
    depth: 1,
    pagination: false,
    overrideAccess: false,
    req,
  })
  return (docs as unknown as EnrollmentDoc[])
    .filter((e) => isPendingRefund({ ...e, refundedAmount: refundedFor(e.order, e.id) }))
    .map((e) => ({
      kind: "refund" as const,
      enrollmentId: e.id,
      orderNumber: typeof e.order === "object" && e.order ? (e.order.number ?? "") : "",
    }))
}

async function waitlistItems(payload: Finder, req: PayloadRequest, lang: string, now: Date): Promise<NeedItem[]> {
  const waiting = await payload.find({
    collection: "waitlist-entries",
    // People already emailed ("notified") are left out: nothing more is asked of the owner.
    where: {
      status: { equals: "waiting" },
      "session.startsAt": { greater_than_equal: now.toISOString() },
      "session.status": { equals: "scheduled" },
    },
    select: { session: true },
    depth: 0,
    pagination: false,
    overrideAccess: false,
    req,
  })
  const perClass = new Map<number, number>()
  for (const w of waiting.docs as unknown as { session: number | { id: number } }[]) {
    const id = idOf(w.session)
    perClass.set(id, (perClass.get(id) ?? 0) + 1)
  }
  if (perClass.size === 0) return []

  const ids = [...perClass.keys()]
  const locale = contentLocale(lang)
  const sessions = await payload.find({
    collection: "sessions",
    where: {
      and: [
        { id: { in: ids } },
        { startsAt: { greater_than_equal: now.toISOString() } },
        { status: { equals: "scheduled" } },
      ],
    },
    select: { startsAt: true, capacity: true, status: true, course: true },
    populate: { courses: { title: true } },
    sort: "startsAt",
    depth: 1,
    pagination: false,
    locale,
    fallbackLocale: fallbackLocaleOf(locale),
    overrideAccess: false,
    req,
  })
  const upcoming = sessions.docs as unknown as SessionDoc[]
  if (upcoming.length === 0) return []
  const upcomingIds = upcoming.map((s) => s.id)

  const [seats, holds] = await Promise.all([
    payload.find({
      collection: "enrollments",
      where: { and: [{ session: { in: upcomingIds } }, { status: { equals: "confirmed" } }] },
      select: { session: true },
      depth: 0,
      pagination: false,
      overrideAccess: false,
      req,
    }),
    payload.find({
      collection: "seat-holds",
      where: {
        and: [
          { session: { in: upcomingIds } },
          { status: { equals: "active" } },
          { expiresAt: { greater_than: now.toISOString() } },
        ],
      },
      select: { session: true, quantity: true },
      depth: 0,
      pagination: false,
      overrideAccess: false,
      req,
    }),
  ])
  const taken = new Map<number, number>()
  for (const e of seats.docs as unknown as { session: number | { id: number } }[]) {
    taken.set(idOf(e.session), (taken.get(idOf(e.session)) ?? 0) + 1)
  }
  for (const h of holds.docs as unknown as { session: number | { id: number }; quantity?: number | null }[]) {
    taken.set(idOf(h.session), (taken.get(idOf(h.session)) ?? 0) + (h.quantity ?? 1))
  }

  return upcoming.flatMap((s) => {
    const free = (s.capacity ?? 0) - (taken.get(s.id) ?? 0)
    if (free <= 0) return []
    return [{
      kind: "waitlist" as const,
      classId: s.id,
      courseTitle: courseTitleOf(s.course),
      startsAt: s.startsAt,
      waiting: perClass.get(s.id) ?? 0,
      free,
    }]
  })
}

async function stripeItems(payload: Finder, req: PayloadRequest, lang: string): Promise<NeedItem[]> {
  const locale = contentLocale(lang)
  const { docs } = await payload.find({
    collection: "courses",
    where: { and: [{ status: { equals: "published" } }, { stripeSyncStatus: { equals: "error" } }] },
    select: { title: true },
    depth: 0,
    pagination: false,
    locale,
    fallbackLocale: fallbackLocaleOf(locale),
    overrideAccess: false,
    req,
  })
  return (docs as unknown as { id: number; title?: string | null }[]).map((c) => ({
    kind: "stripe" as const,
    courseId: c.id,
    title: c.title || "—",
  }))
}

async function commentItems(payload: Finder, req: PayloadRequest): Promise<NeedItem[]> {
  const { totalDocs } = await payload.find({
    collection: "comments",
    where: { status: { equals: "pending" } },
    limit: 1,
    depth: 0,
    select: {},
    overrideAccess: false,
    req,
  })
  return totalDocs > 0 ? [{ kind: "comments", count: totalDocs }] : []
}

/** Most classes with people waiting that get a line of their own; the rest share one. */
export const MAX_WAITLIST_LINES = 3

/**
 * Keeps the list short: one line per kind for refunds and courses (one matter by name,
 * several as a count), up to three classes with people waiting soonest first, then one line for the rest.
 */
export function condenseNeeds(items: NeedItem[]): NeedItem[] {
  const refunds = items.filter((i) => i.kind === "refund")
  const waitlist = items
    .filter((i): i is Extract<NeedItem, { kind: "waitlist" }> => i.kind === "waitlist")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const stripe = items.filter((i) => i.kind === "stripe")
  const comments = items.filter((i) => i.kind === "comments")
  const rest = waitlist.slice(MAX_WAITLIST_LINES)
  return [
    ...(refunds.length > 1 ? [{ kind: "refunds" as const, count: refunds.length }] : refunds),
    ...waitlist.slice(0, MAX_WAITLIST_LINES),
    ...(rest.length ? [{ kind: "waitlistRest" as const, count: rest.length }] : []),
    ...(stripe.length > 1 ? [{ kind: "stripes" as const, count: stripe.length }] : stripe),
    ...comments,
  ]
}

/** `failed` is true when any source could not be read: the list is then incomplete. */
export type NeedsResult = { items: NeedItem[]; failed: boolean }

export async function fetchNeeds(
  payload: Finder,
  req: PayloadRequest,
  lang: string,
  now = new Date(),
): Promise<NeedsResult> {
  let failed = false
  const safely = async (name: string, run: () => Promise<NeedItem[]>): Promise<NeedItem[]> => {
    try {
      return await run()
    } catch (e) {
      failed = true
      console.error("home.needs.failed", name, e instanceof Error ? e.name : "unknown")
      return []
    }
  }
  const [refunds, waitlist, stripe, comments] = await Promise.all([
    safely("refunds", () => refundItems(payload, req)),
    safely("waitlist", () => waitlistItems(payload, req, lang, now)),
    safely("stripe", () => stripeItems(payload, req, lang)),
    safely("comments", () => commentItems(payload, req)),
  ])
  return { items: condenseNeeds([...refunds, ...waitlist, ...stripe, ...comments]), failed }
}

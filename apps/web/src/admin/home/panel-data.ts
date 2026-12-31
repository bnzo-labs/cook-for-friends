/**
 * Everything the class panel shows. Read with the signed-in person's permissions: the class
 * is opened through Payload with `req`, so a person who cannot read it gets "not found".
 * Seats and attendees come from the commerce module, the same source as the class's own list.
 */
import type { PayloadRequest } from "payload"

import { getEnrollmentView, getSeatCancellationCap, getSeatSummary, listAttendees, type AttendeeRow } from "@/modules/commerce"

import { upcoming } from "../actions/rules"
import { contentLocale, courseTitleOf, fallbackLocaleOf, type SessionDoc } from "./calendar-data"
import { isPendingRefund } from "./needs"
import { dayKeyOf } from "./week"

export type PanelData = {
  id: number
  courseTitle: string
  startsAt: string
  day: string
  cancelled: boolean
  refundsPending: boolean
  upcoming: boolean
  capacity: number
  confirmed: number
  left: number
  waiting: { notified: boolean; email: string; since: string }[]
  coming: { enrollmentId: AttendeeRow["enrollmentId"]; attendance: AttendeeRow["attendance"]; name: string; email: string; phone: string; dietary: string }[]
}

/** The `class` value of the URL: digits only, anything else is no class. */
export function parseClassId(raw: string | string[] | undefined): number | null {
  const v = Array.isArray(raw) ? raw[0] : raw
  return typeof v === "string" && /^\d{1,12}$/.test(v) && Number(v) > 0 ? Number(v) : null
}

/** People coming = confirmed seats only, by name. */
export function toComing(rows: AttendeeRow[]): PanelData["coming"] {
  return rows
    .filter((r) => r.enrollmentStatus === "confirmed")
    .map((r) => ({
      enrollmentId: r.enrollmentId,
      attendance: r.attendance,
      name: [r.firstName, r.lastName].filter(Boolean).join(" ") || r.email,
      email: r.email,
      phone: r.phone ?? "",
      dietary: r.dietaryNotes ?? "",
    }))
}

/** Payload throws `NotFound` (404) for a missing document and `Forbidden` (403) when it cannot be read. */
export function isNotFound(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false
  const { status, name } = e as { status?: unknown; name?: unknown }
  return status === 404 || status === 403 || name === "NotFound" || name === "Forbidden"
}

// Before the job runs, only seats with a positive balance need a refund.
// Once cancelled, the order's linked refunds tell us when the payment arrived.
async function hasPendingRefunds(rows: AttendeeRow[]) {
  for (const { enrollmentId, enrollmentStatus } of rows) {
    if (enrollmentStatus === "confirmed") {
      const result = await getSeatCancellationCap(enrollmentId)
      if (!result.ok) throw new Error("Seat balance unavailable")
      if (result.data.cap > 0) return true
    } else if (enrollmentStatus === "cancelled") {
      const seat = await getEnrollmentView(enrollmentId)
      if (!seat) throw new Error("Seat unavailable")
      if (isPendingRefund(seat)) return true
    }
  }
  return false
}

export async function loadClassPanel(req: PayloadRequest, id: number, lang: string): Promise<PanelData | null> {
  const locale = contentLocale(lang)
  const doc = (await req.payload
    .findByID({
      collection: "sessions",
      id,
      depth: 1,
      locale,
      fallbackLocale: fallbackLocaleOf(locale),
      overrideAccess: false,
      req,
    })
    .catch((e: unknown) => {
      // Missing or not readable = "not found". Any other failure is a load error, never "not found".
      if (isNotFound(e)) return null
      throw e
    })) as SessionDoc | null
  if (!doc) return null

  const [summary, attendees, waiting] = await Promise.all([
    getSeatSummary(id, req.payload),
    listAttendees(id),
    req.payload.find({
      collection: "waitlist-entries",
      where: { and: [{ session: { equals: id } }, { status: { in: ["waiting", "notified"] } }] },
      select: { status: true, email: true, createdAt: true },
      sort: "createdAt",
      depth: 0,
      pagination: false,
      overrideAccess: false,
      req,
    }),
  ])
  if (!summary) throw new Error("Seat summary unavailable")

  return {
    id,
    courseTitle: courseTitleOf(doc.course),
    startsAt: doc.startsAt,
    day: dayKeyOf(doc.startsAt),
    cancelled: doc.status === "cancelled",
    refundsPending: doc.status === "cancelled" && await hasPendingRefunds(attendees),
    upcoming: upcoming(doc.status, doc.startsAt),
    capacity: summary.capacity,
    confirmed: summary.confirmed,
    left: Math.max(0, summary.available),
    waiting: waiting.docs.map((w) => ({
      notified: w.status === "notified",
      email: w.email ?? "",
      since: dayKeyOf(w.createdAt),
    })),
    coming: toComing(attendees),
  }
}

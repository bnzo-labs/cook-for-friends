/**
 * dashboard-data.ts — server-side data fetching for the owner dashboard.
 * Uses Payload local API (no HTTP round-trip).
 * All functions are pure and independently testable.
 */
import type { BasePayload } from "payload"

export type UpcomingSession = {
  id: string | number
  courseTitle: string
  startsAt: string
  endsAt: string
  capacity: number
  confirmed: number
  status: "scheduled" | "cancelled" | "completed"
  isSoldOut: boolean
  isLowFill: boolean
  fillPercent: number
}

export type OrderRow = {
  id: string | number
  number: string
  buyerName: string
  courseTitle: string
  quantity: number
  total: number
  status: string
  paidAt: string | null
}

export type RevenueStats = {
  classesOnly: boolean
  weekTotal: number
  monthTotal: number
  weekOrders: number
  monthOrders: number
  /** Previous period totals for delta display */
  prevWeekTotal: number
  prevMonthTotal: number
}

export type NeedsAttentionItem = {
  kind: "waitlist" | "stripe_error" | "cancelled_unrefunded"
  label: string
  count: number
  link: string
}

/** Fill rate below this threshold triggers isLowFill flag (< 50%). */
const LOW_FILL_THRESHOLD = 0.5

/** Compute fill rate stats for a single session. */
export function computeFillStats(confirmed: number, capacity: number) {
  if (capacity <= 0) return { fillPercent: 0, isSoldOut: false, isLowFill: false }
  const fillPercent = Math.round((confirmed / capacity) * 100)
  const isSoldOut = confirmed >= capacity
  const isLowFill = !isSoldOut && confirmed / capacity < LOW_FILL_THRESHOLD
  return { fillPercent, isSoldOut, isLowFill }
}

/** Net revenue from an order list (total - sum of refund amounts) in [since, until). */
export function computeNetRevenue(
  orders: Array<{
    total: number
    refunds?: Array<{ amount: number }> | null
    paidAt?: string | null
    status: string
  }>,
  since: Date,
  until: Date,
): { total: number; count: number } {
  let total = 0
  let count = 0
  for (const order of orders) {
    if (order.status !== "paid" && order.status !== "partially_refunded") continue
    const paidAt = order.paidAt ? new Date(order.paidAt) : null
    if (!paidAt || paidAt < since || paidAt >= until) continue
    const refunded = (order.refunds ?? []).reduce((s, r) => s + (r.amount ?? 0), 0)
    total += order.total - refunded
    count++
  }
  return { total, count }
}

/** Fetch upcoming sessions for the next 7 days with enrollment counts. */
export async function fetchUpcomingSessions(
  payload: Pick<BasePayload, "find">,
): Promise<UpcomingSession[]> {
  const now = new Date()
  const in7d = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)

  const sessionsRes = await payload.find({
    collection: "sessions",
    where: {
      and: [
        { startsAt: { greater_than_equal: now.toISOString() } },
        { startsAt: { less_than_equal: in7d.toISOString() } },
        { status: { not_equals: "cancelled" } },
      ],
    },
    sort: "startsAt",
    limit: 20,
    depth: 1,
    overrideAccess: true,
    pagination: false,
  })

  const results: UpcomingSession[] = []

  for (const session of sessionsRes.docs) {
    const s = session as unknown as Record<string, unknown>
    const sessionId = s["id"] as string | number
    const capacity = (s["capacity"] as number) ?? 0
    const course = s["course"] as Record<string, unknown> | null | undefined
    const courseTitle =
      (course?.["title"] as Record<string, unknown>)?.["fr"] ??
      (course?.["title"] as string) ??
      "—"

    // Count confirmed enrollments for this session
    const enrollRes = await payload.find({
      collection: "enrollments",
      where: {
        and: [
          { session: { equals: sessionId } },
          { status: { equals: "confirmed" } },
        ],
      },
      limit: 0,
      pagination: false,
      overrideAccess: true,
    })
    const confirmed = enrollRes.totalDocs ?? 0
    const { fillPercent, isSoldOut, isLowFill } = computeFillStats(confirmed, capacity)

    results.push({
      id: sessionId,
      courseTitle: String(courseTitle),
      startsAt: s["startsAt"] as string,
      endsAt: s["endsAt"] as string,
      capacity,
      confirmed,
      status: s["status"] as "scheduled" | "cancelled" | "completed",
      isSoldOut,
      isLowFill,
      fillPercent,
    })
  }

  return results
}

const timeZone = "America/Toronto"
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone })
const zoneOffset = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })

function montrealMidnight(calendarDate: Date) {
  // UTC midnight falls on the prior evening in Montréal, before any 2 am clock change.
  const offset = zoneOffset.formatToParts(calendarDate)
    .find(part => part.type === "timeZoneName")?.value.replace("GMT", "")
  if (!offset) throw new Error("Missing Montréal time zone offset")
  return new Date(calendarDate.toISOString().slice(0, 10) + "T00:00:00" + offset)
}

/** Fetch revenue stats (this week + this month). */
export async function fetchRevenueStats(
  payload: Pick<BasePayload, "find">,
  staff: boolean,
  now = new Date(),
): Promise<RevenueStats> {
  // Use UTC fields for calendar arithmetic, then resolve each local midnight separately.
  const today = new Date(calendar.format(now))
  const year = today.getUTCFullYear()
  const monthIndex = today.getUTCMonth()
  const sunday = today.getUTCDate() - today.getUTCDay()
  const startOfWeek = montrealMidnight(new Date(Date.UTC(year, monthIndex, sunday)))
  const startOfPrevWeek = montrealMidnight(new Date(Date.UTC(year, monthIndex, sunday - 7)))
  const startOfMonth = montrealMidnight(new Date(Date.UTC(year, monthIndex, 1)))
  const startOfPrevMonth = montrealMidnight(new Date(Date.UTC(year, monthIndex - 1, 1)))

  const ordersRes = await payload.find({
    collection: "orders",
    where: {
      or: [
        { status: { equals: "paid" } },
        { status: { equals: "partially_refunded" } },
      ],
    },
    limit: 500,
    depth: 0,
    overrideAccess: true,
    pagination: false,
  })

  let classesOnly = !staff
  let orders: Parameters<typeof computeNetRevenue>[0] = ordersRes.docs
  if (staff) {
    try {
      const statuses = ["paid", "ready", "completed"]
      const { docs } = await payload.find({
        collection: "dessert-orders",
        overrideAccess: true,
        depth: 0,
        pagination: false,
        select: { status: true, createdAt: true, total: true, refunds: { amount: true } },
        where: {
          status: { in: statuses },
          createdAt: { greater_than_equal: startOfPrevMonth.toISOString(), less_than_equal: now.toISOString() },
        },
      })
      // Dessert checkout has no paidAt. All three settled states can have partial refunds.
      const desserts = docs
        .filter(order => statuses.includes(order.status))
        .map(({ createdAt, total, refunds }) => ({ paidAt: createdAt, status: "paid", total, refunds }))
      orders = orders.concat(desserts)
    } catch (e) {
      console.error("dashboard.dessertRevenue.failed", e instanceof Error ? e.name : "unknown")
      classesOnly = true
    }
  }

  const afterNow = new Date(now.getTime() + 1)
  const week = computeNetRevenue(orders, startOfWeek, afterNow)
  const month = computeNetRevenue(orders, startOfMonth, afterNow)
  const prevWeek = computeNetRevenue(orders, startOfPrevWeek, startOfWeek)
  const prevMonth = computeNetRevenue(orders, startOfPrevMonth, startOfMonth)

  return {
    classesOnly,
    weekTotal: week.total,
    weekOrders: week.count,
    monthTotal: month.total,
    monthOrders: month.count,
    prevWeekTotal: prevWeek.total,
    prevMonthTotal: prevMonth.total,
  }
}

/** Fetch the 5 most recent paid orders. */
export async function fetchLatestOrders(
  payload: Pick<BasePayload, "find">,
): Promise<OrderRow[]> {
  const res = await payload.find({
    collection: "orders",
    where: {
      or: [
        { status: { equals: "paid" } },
        { status: { equals: "partially_refunded" } },
        { status: { equals: "refunded" } },
        { status: { equals: "cancelled" } },
      ],
    },
    sort: "-createdAt",
    limit: 5,
    depth: 1,
    overrideAccess: true,
    pagination: false,
  })

  return res.docs.map((doc) => {
    const d = doc as unknown as Record<string, unknown>
    const customer = d["customer"] as Record<string, unknown> | null | undefined
    const firstName = (customer?.["firstName"] as string) ?? ""
    const lastName = (customer?.["lastName"] as string) ?? ""
    const buyerName = `${firstName} ${lastName}`.trim() || (d["email"] as string) || "—"

    const items = (d["items"] as Array<Record<string, unknown>>) ?? []
    const firstItem = items[0]
    const course = firstItem?.["course"] as Record<string, unknown> | null | undefined
    const courseTitle =
      (course?.["title"] as Record<string, unknown>)?.["fr"] ??
      (course?.["title"] as string) ??
      (firstItem?.["description"] as string) ??
      "—"

    return {
      id: d["id"] as string | number,
      number: (d["number"] as string) ?? "—",
      buyerName,
      courseTitle: String(courseTitle),
      quantity: (firstItem?.["quantity"] as number) ?? 1,
      total: (d["total"] as number) ?? 0,
      status: (d["status"] as string) ?? "—",
      paidAt: (d["paidAt"] as string | null) ?? null,
    }
  })
}

/** Fetch items that need attention: waitlist, stripe errors, cancelled+unrefunded. */
export async function fetchNeedsAttention(
  payload: Pick<BasePayload, "find">,
  lang: "es" | "en" = "es",
): Promise<NeedsAttentionItem[]> {
  const items: NeedsAttentionItem[] = []

  // Waitlist entries waiting for a spot
  const waitlistRes = await payload.find({
    collection: "waitlist-entries",
    where: { status: { equals: "waiting" } },
    limit: 0,
    pagination: false,
    overrideAccess: true,
  })
  if (waitlistRes.totalDocs > 0) {
    const n = waitlistRes.totalDocs
    const label =
      lang === "en"
        ? `${n} waitlist entr${n !== 1 ? "ies" : "y"} pending`
        : `${n} inscripción${n !== 1 ? "es" : ""} en lista de espera`
    items.push({
      kind: "waitlist",
      label,
      count: n,
      link: "/admin/collections/waitlist-entries?where[status][equals]=waiting",
    })
  }

  // Courses with Stripe sync errors
  const stripeErrRes = await payload.find({
    collection: "courses",
    where: { stripeSyncStatus: { equals: "error" } },
    limit: 0,
    pagination: false,
    overrideAccess: true,
  })
  if (stripeErrRes.totalDocs > 0) {
    const n = stripeErrRes.totalDocs
    const label =
      lang === "en"
        ? `${n} course${n !== 1 ? "s" : ""} with Stripe sync error`
        : `${n} curso${n !== 1 ? "s" : ""} con error de sincronización Stripe`
    items.push({
      kind: "stripe_error",
      label,
      count: n,
      link: "/admin/collections/courses?where[stripeSyncStatus][equals]=error",
    })
  }

  // Cancelled orders that haven't been refunded
  const cancelledRes = await payload.find({
    collection: "orders",
    where: { status: { equals: "cancelled" } },
    limit: 0,
    pagination: false,
    overrideAccess: true,
  })
  if (cancelledRes.totalDocs > 0) {
    const n = cancelledRes.totalDocs
    const label =
      lang === "en"
        ? `${n} cancelled order${n !== 1 ? "s" : ""} without refund`
        : `${n} pedido${n !== 1 ? "s" : ""} cancelado${n !== 1 ? "s" : ""} sin reembolso`
    items.push({
      kind: "cancelled_unrefunded",
      label,
      count: n,
      link: "/admin/collections/orders?where[status][equals]=cancelled",
    })
  }

  return items
}

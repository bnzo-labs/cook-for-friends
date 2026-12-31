/**
 * dashboard-data.ts — revenue figures for the admin Revenue screen (`/admin/revenue`).
 * Uses Payload local API (no HTTP round-trip). Montréal calendar periods.
 * The calendar and "Needs you" on Home read their own data in `admin/home/`.
 */
import type { BasePayload, PayloadRequest } from "payload"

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

const timeZone = "America/Toronto"
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone })
const zoneOffset = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })

/** The instant a Montréal calendar day begins. `calendarDate` is that day at UTC midnight. */
export function montrealMidnight(calendarDate: Date) {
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
  req?: PayloadRequest,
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
      status: { in: ["paid", "partially_refunded"] },
      paidAt: { greater_than_equal: startOfPrevMonth.toISOString(), less_than_equal: now.toISOString() },
    },
    select: { status: true, paidAt: true, total: true, refunds: { amount: true } },
    req,
    depth: 0,
    overrideAccess: !req,
    pagination: false,
  })

  let classesOnly = !staff
  let orders: Parameters<typeof computeNetRevenue>[0] = ordersRes.docs
  if (staff) {
    try {
      const statuses = ["paid", "ready", "completed"]
      const { docs } = await payload.find({
        collection: "dessert-orders",
        req,
        overrideAccess: !req,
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

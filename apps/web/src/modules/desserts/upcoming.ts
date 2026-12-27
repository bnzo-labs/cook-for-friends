import type { PayloadRequest } from "payload"
import { isStaff } from "@/modules/identity"
import type { DessertOrder } from "@/payload-types"
import { prepDate } from "./prep"

export const upcomingLimit = 5
const open = ["paid", "ready"]

type Finder = Pick<PayloadRequest["payload"], "find">
export type UpcomingDessertOrder = Pick<DessertOrder, "id" | "number" | "name" | "date" | "method" | "total"> & {
  status: "paid" | "ready"
  window: Pick<DessertOrder["window"], "label" | "start" | "end">
}

/** The next paid or ready orders from today (Montréal) on: nearest date first, then window start. */
export async function getUpcomingDessertOrders(
  payload: Finder,
  now = new Date(),
  limit = upcomingLimit,
): Promise<UpcomingDessertOrder[]> {
  const { docs } = await payload.find({
    collection: "dessert-orders", overrideAccess: true, depth: 0, pagination: false, limit,
    sort: ["date", "window.start", "number"],
    where: { and: [{ date: { greater_than_equal: prepDate(undefined, now) } }, { status: { in: open } }] },
  })
  return docs.map(({ id, number, name, date, method, total, status, window }) => ({
    id, number, name, date, method, total, status: status as "paid" | "ready",
    window: { label: window.label, start: window.start, end: window.end },
  }))
}

/** Count paid and ready orders per day, in date order, keeping only the first `limit` days. */
export function countByDay(orders: Pick<DessertOrder, "date">[], limit = upcomingLimit) {
  const days = new Map<string, number>()
  for (const { date } of orders) days.set(date, (days.get(date) ?? 0) + 1)
  return [...days].sort(([a], [b]) => a.localeCompare(b)).slice(0, limit).map(([date, count]) => ({ date, count }))
}

/** The next days after `day` that still have paid or ready orders. Staff and admins only. */
export async function loadUpcomingDays(req: PayloadRequest, day: string) {
  if (!isStaff(req.user)) return []
  const { docs } = await req.payload.find({
    collection: "dessert-orders", req, overrideAccess: false, depth: 0, pagination: false,
    select: { date: true },
    where: { and: [{ date: { greater_than: day } }, { status: { in: open } }] },
  })
  return countByDay(docs)
}

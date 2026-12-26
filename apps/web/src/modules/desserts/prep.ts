import type { PayloadRequest } from "payload"
import { isStaff } from "@/modules/identity"
import type { DessertOrder } from "@/payload-types"

export function prepDate(input: unknown, now = new Date()) {
  if (typeof input === "string" && /^\d{4}-\d\d-\d\d$/.test(input) &&
    Number.isFinite(Date.parse(input)) && shiftDate(input, 0) === input) return input
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Toronto" }).format(now)
}

export function shiftDate(day: string, offset: number) {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

const visible = ["paid", "ready", "completed"]
type Line = DessertOrder["lines"][number]
export function prepGroups<T extends Pick<DessertOrder, "lines" | "status" | "window">>(orders: T[]) {
  const summary = new Map<string, Line>()
  const windows = new Map<string, T[]>()
  for (const order of orders) {
    if (!visible.includes(order.status)) continue
    const { start, end } = order.window
    const slot = start + " – " + end
    if (!windows.has(slot)) windows.set(slot, [])
    windows.get(slot)!.push(order)
    if (order.status === "completed") continue
    for (const line of order.lines) {
      const key = JSON.stringify([line.dessertId, line.variantId])
      const item = summary.get(key)
      if (item) item.quantity += line.quantity
      else summary.set(key, { ...line })
    }
  }
  return { summary: [...summary.values()], windows: [...windows].sort(([a], [b]) => a.localeCompare(b)) }
}

export async function loadPrep(req: PayloadRequest) {
  if (!isStaff(req.user)) return null
  const day = prepDate(req.query.date)
  const { docs } = await req.payload.find({
    collection: "dessert-orders", req, overrideAccess: false, depth: 0, pagination: false,
    sort: "number", where: { and: [{ date: { equals: day } }, { status: { in: visible } }] },
  })
  return { day, ...prepGroups(docs) }
}

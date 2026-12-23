import type { DessertSetting } from "@/payload-types"

type Method = "pickup" | "delivery"
export type BookedCounts = Partial<Record<Method, Record<string, Record<string, number>>>>
export type Schedule = Pick<
  DessertSetting,
  | "orderingOpen"
  | "noticeHours"
  | "horizonDays"
  | "ordersPerWindow"
  | "closedDates"
  | "pickupDays"
  | "pickupWindows"
  | "deliveryDays"
  | "deliveryWindows"
>

const montreal = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Toronto",
  dateStyle: "short",
  timeStyle: "short",
})
const hour = 3600000

// Sample both sides of a possible offset change. Missing times have no match.
// A repeated hour represents one slot, with notice measured to its first start.
function instant(date: string, time: string) {
  const local = date + " " + time
  const wall = Date.parse(date + "T" + time + "Z")
  for (const sample of [wall - 12 * hour, wall + 12 * hour]) {
    const offset = Date.parse(montreal.format(sample).replace(" ", "T") + "Z") - sample
    const candidate = wall - offset
    if (montreal.format(candidate) === local) return candidate
  }
  return null
}

export function availableDates(settings: Schedule, booked: BookedCounts, now: Date) {
  function forMethod(method: Method) {
    const result: { date: string; windows: Schedule["deliveryWindows"] }[] = []
    if (!settings.orderingOpen) return result
    const cutoff = now.getTime() + settings.noticeHours * hour
    const closed = new Set(settings.closedDates)
    const days = new Set<string>(settings[`${method}Days`])
    const windows = [...settings[`${method}Windows`]].sort((a, b) => a.start.localeCompare(b.start))
    // UTC is only a calendar counter here, each start is resolved independently.
    const cursor = new Date(montreal.format(now).slice(0, 10) + "T00:00Z")
    for (let i = 0; i <= settings.horizonDays; i++, cursor.setUTCDate(cursor.getUTCDate() + 1)) {
      if (!days.has(String(cursor.getUTCDay()))) continue
      const date = cursor.toISOString().slice(0, 10)
      if (closed.has(date)) continue
      const available = windows.filter(({ key, start, end }) => {
        const count = booked[method]?.[date]?.[key] ?? 0
        if (settings.ordersPerWindow != null && count >= settings.ordersPerWindow) return false
        const at = instant(date, start)
        return at !== null && at >= cutoff && instant(date, end) !== null
      })
      if (available.length) result.push({ date, windows: available })
    }
    return result
  }
  return { pickup: forMethod("pickup"), delivery: forMethod("delivery") }
}

export function inDeliveryArea(postalCode: string, area?: string[] | null) {
  const normalize = (value: string) => value.replace(/\s/g, "").toUpperCase()
  const code = normalize(postalCode)
  return !!area?.some((value) => {
    const prefix = normalize(value)
    return prefix.length > 0 && code.startsWith(prefix)
  })
}

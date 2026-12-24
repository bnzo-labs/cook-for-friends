import { sql } from "@payloadcms/db-postgres/drizzle"
import { executorFor, type SqlExecutor } from "@/lib/tx"
import type { DessertOrder } from "@/payload-types"
import type { BookedCounts } from "./schedule"

type Slot = Pick<DessertOrder, "method" | "date"> & { window: { key: string } }

export async function lockWindow(db: SqlExecutor, { method, date, window }: Slot) {
  const key = JSON.stringify(["desserts", method, date, window.key])
  await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`)
}

export async function getBookedCounts(now = new Date()) {
  return counts(await executorFor(), now)
}

export async function counts(db: SqlExecutor, now: Date, slot?: Slot) {
  const filter = slot
    ? sql`AND method=${slot.method} AND date=${slot.date} AND window_key=${slot.window.key}`
    : sql`AND date >= ${new Date(+now - 86400000).toISOString().slice(0, 10)}`
  const { rows } = await db.execute<{ method: Slot["method"]; date: string; window_key: string; n: number }>(sql`
 SELECT method,date,window_key,count(*)::int AS n FROM dessert_orders
 WHERE (status IN ('paid','ready','completed') OR (status='pending' AND reserved_until > ${now.toISOString()}))
 ${filter} GROUP BY method,date,window_key`)
  const result: BookedCounts = {}
  for (const row of rows) {
    const dates = (result[row.method] ??= {})
    const windows = (dates[row.date] ??= Object.create(null))
    windows[row.window_key] = row.n
  }
  return result
}

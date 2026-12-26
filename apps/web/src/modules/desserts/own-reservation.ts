import { createHash } from "node:crypto"
import { sql } from "@payloadcms/db-postgres/drizzle"
import { executorFor, type SqlExecutor } from "@/lib/tx"
import { counts } from "./reservations"
import type { BookedCounts } from "./schedule"

type Method = "pickup" | "delivery"

/** SHA-256 hex of the cart cookie, the same digest the order stores. */
export const cartDigest = (token: string) => createHash("sha256").update(token).digest("hex")

/** Takes `own` away from `booked`. Pure; never goes below zero and drops empty entries. */
export function subtractCounts(booked: BookedCounts, own: BookedCounts): BookedCounts {
  const result: BookedCounts = {}
  for (const method of ["pickup", "delivery"] as const) {
    for (const [date, windows] of Object.entries(booked[method] ?? {})) {
      for (const [key, n] of Object.entries(windows)) {
        const left = n - (own[method]?.[date]?.[key] ?? 0)
        if (left <= 0) continue
        const dates = (result[method] ??= {})
        const row = (dates[date] ??= Object.create(null) as Record<string, number>)
        row[key] = left
      }
    }
  }
  return result
}

async function pendingOf(db: SqlExecutor, digest: string, now: Date) {
  const { rows } = await db.execute<{ method: Method; date: string; window_key: string; n: number }>(sql`
 SELECT method,date,window_key,count(*)::int AS n FROM dessert_orders
 WHERE status='pending' AND reserved_until > ${now.toISOString()} AND cart_token=${digest}
 GROUP BY method,date,window_key`)
  const result: BookedCounts = {}
  for (const row of rows) {
    const dates = (result[row.method] ??= {})
    const windows = (dates[row.date] ??= Object.create(null) as Record<string, number>)
    windows[row.window_key] = row.n
  }
  return result
}

/**
 * Booked counts as this customer should see them: their own unexpired pending reservation
 * is left out. Checkout expires it before it counts, so it would accept that window anyway.
 * With no cart cookie this equals `getBookedCounts`.
 */
export async function getBookedCountsFor(cartToken: string | null, now = new Date()): Promise<BookedCounts> {
  const db = await executorFor()
  const booked = await counts(db, now)
  if (!cartToken) return booked
  return subtractCounts(booked, await pendingOf(db, cartDigest(cartToken), now))
}

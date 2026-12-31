import { getSessionView } from "@/modules/catalog"
import type { OrderSummary } from "@/modules/commerce"
import type { Locale } from "@/modules/_shared"

/** What one order bought, in the reader's language. */
export type ReceiptLine = {
  /** The class name. */
  title: string
  /** The class date (ISO) when the order is for a dated class. */
  startsAt: string | null
  /** Number of places; null for an item that is not a dated class. */
  places: number | null
}

/**
 * The stored `description` is the product name Stripe sold, which is written in French only. So the line is built
 * from the class itself (its name in the reader's language and its date); the stored text is the fallback when
 * the class can no longer be found.
 */
export async function loadReceiptLines(orders: readonly OrderSummary[], locale: Locale): Promise<Record<string, ReceiptLine[]>> {
  const ids = [...new Set(orders.flatMap((o) => o.items.flatMap((i) => (i.sessionId != null ? [String(i.sessionId)] : []))))]
  const views = await Promise.all(
    ids.map(async (id) => {
      try {
        return [id, await getSessionView(id, locale)] as const
      } catch (error) {
        // A failed lookup falls back to the stored text, but is not hidden. Only the error's name and the class id
        // are logged, never anything about the customer.
        console.error("[portal] receipt line lookup failed", { sessionId: id, errorName: error instanceof Error ? error.name : "unknown" })
        return [id, null] as const
      }
    }),
  )
  const bySession = new Map(views)
  return Object.fromEntries(
    orders.map((order) => [
      String(order.id),
      order.items.map((item): ReceiptLine => {
        const view = item.sessionId != null ? bySession.get(String(item.sessionId)) : null
        return {
          title: view?.courseTitle || item.description,
          startsAt: view?.startsAt ?? null,
          // Places only mean something for a dated class; an online course is one purchase.
          places: item.sessionId != null ? item.quantity : null,
        }
      }),
    ]),
  )
}

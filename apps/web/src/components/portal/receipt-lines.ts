import { getSessionView } from "@/modules/catalog"
import type { OrderSummary } from "@/modules/commerce"
import type { Locale } from "@/modules/_shared"

/** What one order bought, in the reader's language. */
export type ReceiptLine = {
  /** The class name. */
  title: string
  /** The class date (ISO) when the order is for a dated class. */
  startsAt: string | null
  places: number
}

/**
 * The stored `description` is the product name Stripe sold, which is written in French only. So the line is built
 * from the class itself (its name in the reader's language and its date); the stored text is the fallback when
 * the class can no longer be found.
 */
export async function loadReceiptLines(orders: readonly OrderSummary[], locale: Locale): Promise<Record<string, ReceiptLine[]>> {
  const ids = [...new Set(orders.flatMap((o) => o.items.flatMap((i) => (i.sessionId != null ? [String(i.sessionId)] : []))))]
  const views = await Promise.all(ids.map(async (id) => [id, await getSessionView(id, locale).catch(() => null)] as const))
  const bySession = new Map(views)
  return Object.fromEntries(
    orders.map((order) => [
      String(order.id),
      order.items.map((item): ReceiptLine => {
        const view = item.sessionId != null ? bySession.get(String(item.sessionId)) : null
        return {
          title: view?.courseTitle || item.description,
          startsAt: view?.startsAt ?? null,
          places: item.quantity,
        }
      }),
    ]),
  )
}

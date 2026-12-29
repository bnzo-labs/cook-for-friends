/**
 * What a list reads from its URL: the filter, the page and the open class.
 * Anything invalid falls back to a safe value, never to an error.
 */
export const PAGE_SIZE = 50

type Raw = string | string[] | undefined
const first = (raw: Raw): string | undefined => (Array.isArray(raw) ? raw[0] : raw)

/** The `filter` value, or the first allowed value when it is missing or unknown. */
export function parseFilter<T extends string>(raw: Raw, allowed: readonly T[]): T {
  const v = first(raw)
  return allowed.find((a) => a === v) ?? allowed[0]!
}

/** The `page` value: a whole number from 1. Anything else is page 1. */
export function parsePage(raw: Raw): number {
  const v = first(raw)
  return typeof v === "string" && /^\d{1,6}$/.test(v) && Number(v) > 0 ? Number(v) : 1
}

export type Paging = { page: number; pages: number; total: number; from: number; to: number }

/** Page numbers for `total` rows. A page past the end becomes the last page. */
export function pagingOf(total: number, requested: number): Paging {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(Math.max(1, requested), pages)
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  return { page, pages, total, from, to: Math.min(total, page * PAGE_SIZE) }
}

export function slicePage<T>(rows: readonly T[], paging: Paging): T[] {
  return rows.slice((paging.page - 1) * PAGE_SIZE, paging.page * PAGE_SIZE)
}

/** `openId` is the open record of the list: a class, an order or a customer. */
export type ListState = { filter: string; page: number; openId: number | null }

/** An id in the URL: digits only, anything else is no record. */
export function parseRecordId(raw: Raw): number | null {
  const v = first(raw)
  return typeof v === "string" && /^\d{1,12}$/.test(v) && Number(v) > 0 ? Number(v) : null
}

/** `<base>?filter=…&page=…&<param>=…`. The first filter and page 1 stay out of the URL. `param` is `class` unless said. */
export function listHref(base: string, state: ListState, firstFilter: string, param = "class"): string {
  const q = new URLSearchParams()
  if (state.filter !== firstFilter) q.set("filter", state.filter)
  if (state.page > 1) q.set("page", String(state.page))
  if (state.openId) q.set(param, String(state.openId))
  const qs = q.toString()
  return qs ? `${base}?${qs}` : base
}

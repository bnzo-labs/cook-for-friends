import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/headers", () => ({ headers: async () => new Headers() }))
vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("redirected") }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/admin" }))
vi.mock("payload", () => ({ createLocalReq: async () => ({}) }))
vi.mock("@/modules/identity", () => ({ isStaff: () => true }))
vi.mock("@payloadcms/ui", () => ({ DefaultListView: () => null }))
vi.mock("../../home/ClassPanel", () => ({ ClassPanel: () => null, PanelHead: () => null, PanelMissing: () => null, PANEL_HEADING: "h" }))
vi.mock("../../home/panel-data", () => ({ loadClassPanel: vi.fn(), isNotFound: () => false }))
vi.mock("../ListAddress", () => ({ ListAddress: () => null }))
const paging = { page: 1, pages: 1, total: 0, from: 0, to: 0 }
vi.mock("../orders-data", () => ({ loadOrders: async () => ({ rows: [], paging, counts: { all: 0, paid: 0, refunded: 0 } }), loadOrderPanel: vi.fn(), fullName: () => "" }))
vi.mock("../customers-data", () => ({ loadCustomers: async () => ({ rows: [], paging, counts: { all: 0, coming: 0, waiting: 0 } }), loadCustomerPanel: vi.fn(), PANEL_ORDERS: 20 }))

import { CUSTOMER_FILTERS } from "../customer-rules"
import { columns as customerColumns, CustomersListView } from "../CustomersListView"
import type { ListProps } from "../list-context"
import { OrdersListView } from "../OrdersListView"
import { ORDER_FILTERS } from "../order-rules"
import { recordWords } from "../record-words"

const propsOf = (lang: string, filter: string) =>
  ({ payload: { config: { routes: { admin: "/admin" } } }, user: { id: 1 }, searchParams: { filter }, i18n: { language: lang } }) as unknown as ListProps
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ")

describe("the sentence of an empty filter", () => {
  for (const lang of ["es", "en"] as const) {
    const w = recordWords(lang)
    it.each(ORDER_FILTERS)(`orders, ${lang}: %s says its own sentence and shows no table`, async (filter) => {
      const html = renderToStaticMarkup(await OrdersListView(propsOf(lang, filter)))
      expect(html).toContain('class="cff-empty"')
      expect(text(html)).toContain(w.orderEmpty[filter])
      expect(html).not.toContain("<table")
      expect(html).not.toContain('role="alert"')
    })
    it.each(CUSTOMER_FILTERS)(`customers, ${lang}: %s says its own sentence and shows no table`, async (filter) => {
      const html = renderToStaticMarkup(await CustomersListView(propsOf(lang, filter)))
      expect(html).toContain('class="cff-empty"')
      expect(text(html)).toContain(w.customerEmpty[filter])
      expect(html).not.toContain("<table")
      expect(html).not.toContain('role="alert"')
    })
  }

  it("a known zero is shown as 0 in the Orders column, and the next class carries the year when it isn't this one", () => {
    const cols = customerColumns("en", recordWords("en"))
    const base = { id: 1, name: "", email: "a@example.com", phone: "", orders: 0, next: null }
    const orders = cols.find((c) => c.key === "orders")!
    expect(renderToStaticMarkup(<>{orders.cell({ ...base })}</>)).toBe("0")
    expect(renderToStaticMarkup(<>{orders.cell({ ...base, orders: 3 })}</>)).toBe("3")
    const next = cols.find((c) => c.key === "next")!
    const far = { classId: 1, courseTitle: "Pasta", startsAt: "2020-03-10T20:00:00Z", day: "2020-03-10" }
    expect(text(renderToStaticMarkup(<>{next.cell({ ...base, next: far })}</>))).toContain("Tue Mar 10, 2020")
  })

  it("every filter has a different sentence, in both languages", () => {
    for (const lang of ["es", "en"] as const) {
      const w = recordWords(lang)
      expect(new Set(Object.values(w.orderEmpty)).size).toBe(ORDER_FILTERS.length)
      expect(new Set(Object.values(w.customerEmpty)).size).toBe(CUSTOMER_FILTERS.length)
    }
  })
})

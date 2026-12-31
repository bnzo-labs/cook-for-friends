import type { ReactNode } from "react"

import type { Lang } from "../frame/strings"
import { dateWithYear, weekdayDate } from "../home/format"
import { DataTable, type Column } from "./DataTable"
import { isDrawer, logFailure, payloadDrawerList, readyFor, type ListProps, type Ready } from "./list-context"
import { listHref, parseFilter, type ListState } from "./list-params"
import { ListScreen } from "./ListScreen"
import { loadOrderPanel, loadOrders, type OrderPanelData, type OrderRow } from "./orders-data"
import { OrderPanel } from "./OrderPanel"
import { ORDER_FILTERS, type OrderStatusWord } from "./order-rules"
import { money, recordWords, type RecordWords } from "./record-words"

const TONE: Record<OrderStatusWord, string> = { pending: "cff-soft", paid: "", refunded: "", partial: "", cancelled: "cff-soft" }
const personOf = (o: OrderRow) => o.name || o.email

function columns(lang: Lang, w: RecordWords): Column<OrderRow>[] {
  return [
    { key: "number", header: w.number, width: 112, cell: (o) => <b>{o.number}</b> },
    { key: "customer", header: w.customer, cell: (o) => <span className="cff-clip" title={personOf(o)}>{personOf(o)}</span> },
    { key: "bought", header: w.bought, cell: (o) => <span className="cff-clip" title={o.bought}>{o.bought}</span> },
    { key: "classDate", header: w.classDate, width: 144, tier: "wide", cell: (o) => (o.classDay ? weekdayDate(o.classDay, lang) : "") },
    { key: "seats", header: w.seats, width: 64, align: "end", tier: "wide", cell: (o) => o.seats ?? "" },
    { key: "total", header: w.total, width: 92, align: "end", cell: (o) => money(o.total) },
    { key: "status", header: w.status, width: 152, cell: (o) => <span className={TONE[o.status]}>{w.orderStatus[o.status]}</span> },
    { key: "ordered", header: w.ordered, width: 112, tier: "roomy", cell: (o) => dateWithYear(o.orderedDay, lang) },
  ]
}

async function panelOf(r: Ready, closeHref: string, w: RecordWords): Promise<ReactNode> {
  if (r.openId === null) return null
  let data: OrderPanelData | null = null
  let failed = false
  try {
    data = await loadOrderPanel(r.req, r.openId, r.lang)
  } catch (e) {
    logFailure("orders.panel.failed")(e)
    failed = true
  }
  return <OrderPanel data={data} loadFailed={failed} orderId={r.openId} closeHref={closeHref} admin={r.admin} lang={r.lang} t={r.t} w={w} backLabel={w.ordersTitle} />
}

/** The Orders list (`/admin/collections/orders`). A row opens the order in a panel. Nobody adds an order by hand. */
export async function OrdersListView(props: ListProps) {
  if (await isDrawer()) return payloadDrawerList(props)
  const r = await readyFor(props, "order")
  const w = recordWords(r.lang)
  const filter = parseFilter(r.rawFilter, ORDER_FILTERS)
  const base = `${r.admin}/collections/orders`
  const state: ListState = { filter, page: r.page, openId: r.openId }
  const hrefWith = (patch: Partial<ListState>) => listHref(base, { ...state, ...patch }, ORDER_FILTERS[0], "order")

  const [loaded, panel] = await Promise.all([
    loadOrders(props.payload, r.req, { filter, page: r.page, lang: r.lang }).catch(logFailure("orders.list.failed")),
    panelOf(r, hrefWith({ openId: null }), w),
  ])
  return (
    <ListScreen
      adding={props.searchParams?.add === "1" ? r : undefined}
      address={hrefWith({ page: loaded?.paging.page ?? r.page })}
      title={w.ordersTitle}
      filtersLabel={r.w.filtersLabel}
      filters={ORDER_FILTERS.map((key) => ({ key, label: w.orderFilter[key], count: loaded?.counts[key] ?? 0, href: hrefWith({ filter: key, page: 1, openId: null }) }))}
      current={filter}
      note={w.orderNote[filter]}
      error={loaded ? undefined : r.w.listError}
      empty={w.orderEmpty[filter]}
      hasRows={(loaded?.rows.length ?? 0) > 0}
      body={
        loaded ? (
          <DataTable
            caption={r.w.tableCaption(w.ordersTitle, w.orderFilter[filter])}
            rows={loaded.rows}
            columns={columns(r.lang, w)}
            rowKey={(o) => String(o.id)}
            hrefOf={(o) => hrefWith({ openId: o.id })}
            idOf={(o) => o.id}
            kind="order"
            isOpen={(o) => o.id === r.openId}
            card={(o) => ({
              title: `${o.number}, ${personOf(o)}`,
              right: money(o.total),
              line: o.bought,
              lineRight: <span className={o.status === "paid" ? "cff-soft" : TONE[o.status]}>{o.status === "paid" ? dateWithYear(o.orderedDay, r.lang) : w.orderStatus[o.status]}</span>,
            })}
          />
        ) : null
      }
      paging={loaded?.paging ?? null}
      pageHref={(page) => hrefWith({ page, openId: null })}
      pageWords={{ range: loaded ? r.w.pageOf(loaded.paging.from, loaded.paging.to, loaded.paging.total) : "", label: r.w.pagination, prev: r.w.prevPage, next: r.w.nextPage }}
      panel={panel}
      panelLabel={w.orderPanel}
    />
  )
}

export default OrdersListView

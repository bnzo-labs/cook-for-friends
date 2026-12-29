import type { ReactNode } from "react"

import type { Lang } from "../frame/strings"
import { monthDay, weekdayShort } from "../home/format"
import { CustomerPanel } from "./CustomerPanel"
import { CUSTOMER_FILTERS } from "./customer-rules"
import { loadCustomerPanel, loadCustomers, type CustomerPanelData, type CustomerRow } from "./customers-data"
import { DataTable, type Column } from "./DataTable"
import { isDrawer, logFailure, payloadDrawerList, readyFor, type ListProps, type Ready } from "./list-context"
import { listHref, parseFilter, type ListState } from "./list-params"
import { ListScreen } from "./ListScreen"
import { recordWords, type RecordWords } from "./record-words"

const personOf = (c: CustomerRow) => c.name || c.email
const telOf = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`

function columns(lang: Lang, w: RecordWords): Column<CustomerRow>[] {
  return [
    { key: "customer", header: w.customer, width: 200, cell: (c) => <b className="cff-clip" title={personOf(c)}>{personOf(c)}</b> },
    { key: "phone", header: w.phone, width: 132, tier: "wide", cell: (c) => (c.phone ? <a className="cff-above" href={telOf(c.phone)}>{c.phone}</a> : "") },
    { key: "email", header: w.email, cell: (c) => (c.email ? <a className="cff-above cff-clip" href={`mailto:${c.email}`} title={c.email}>{c.email}</a> : "") },
    { key: "orders", header: w.orders, width: 76, align: "end", cell: (c) => c.orders || "" },
    {
      key: "next",
      header: w.nextClass,
      width: 220,
      tier: "roomy",
      cell: (c) => (c.next ? <span className="cff-clip" title={c.next.courseTitle}>{`${c.next.courseTitle}, ${weekdayShort(c.next.day, lang)} ${monthDay(c.next.day, lang)}`}</span> : ""),
    },
  ]
}

async function panelOf(r: Ready, closeHref: string, w: RecordWords): Promise<ReactNode> {
  if (r.openId === null) return null
  let data: CustomerPanelData | null = null
  let failed = false
  try {
    data = await loadCustomerPanel(r.req, r.openId, r.lang)
  } catch (e) {
    logFailure("customers.panel.failed")(e)
    failed = true
  }
  return <CustomerPanel data={data} loadFailed={failed} customerId={r.openId} closeHref={closeHref} admin={r.admin} lang={r.lang} t={r.t} w={w} backLabel={w.customersTitle} />
}

/** The Customers list (`/admin/collections/customers`). A row opens the customer in a panel. */
export async function CustomersListView(props: ListProps) {
  if (await isDrawer()) return payloadDrawerList(props)
  const r = await readyFor(props, "customer")
  const w = recordWords(r.lang)
  const filter = parseFilter(r.rawFilter, CUSTOMER_FILTERS)
  const base = `${r.admin}/collections/customers`
  const state: ListState = { filter, page: r.page, openId: r.openId }
  const hrefWith = (patch: Partial<ListState>) => listHref(base, { ...state, ...patch }, CUSTOMER_FILTERS[0], "customer")

  const [loaded, panel] = await Promise.all([
    loadCustomers(props.payload, r.req, { filter, page: r.page, lang: r.lang }).catch(logFailure("customers.list.failed")),
    panelOf(r, hrefWith({ openId: null }), w),
  ])
  return (
    <ListScreen
      address={hrefWith({ page: loaded?.paging.page ?? r.page })}
      title={w.customersTitle}
      filtersLabel={r.w.filtersLabel}
      filters={CUSTOMER_FILTERS.map((key) => ({ key, label: w.customerFilter[key], count: loaded?.counts[key] ?? 0, href: hrefWith({ filter: key, page: 1, openId: null }) }))}
      current={filter}
      error={loaded ? undefined : r.w.listError}
      empty={w.customerEmpty[filter]}
      hasRows={(loaded?.rows.length ?? 0) > 0}
      body={
        loaded ? (
          <DataTable
            caption={r.w.tableCaption(w.customersTitle, w.customerFilter[filter])}
            rows={loaded.rows}
            columns={columns(r.lang, w)}
            rowKey={(c) => String(c.id)}
            hrefOf={(c) => hrefWith({ openId: c.id })}
            idOf={(c) => c.id}
            kind="customer"
            isOpen={(c) => c.id === r.openId}
            card={(c) => ({
              title: personOf(c),
              line: (
                <>
                  {c.phone ? <a className="cff-above" href={telOf(c.phone)}>{c.phone}</a> : c.name ? <a className="cff-above" href={`mailto:${c.email}`}>{c.email}</a> : null}
                  {c.next ? <span className="cff-cards__next">{`${c.next.courseTitle}, ${weekdayShort(c.next.day, r.lang)} ${monthDay(c.next.day, r.lang)}`}</span> : null}
                </>
              ),
            })}
          />
        ) : null
      }
      paging={loaded?.paging ?? null}
      pageHref={(page) => hrefWith({ page, openId: null })}
      pageWords={{ range: loaded ? r.w.pageOf(loaded.paging.from, loaded.paging.to, loaded.paging.total) : "", label: r.w.pagination, prev: r.w.prevPage, next: r.w.nextPage }}
      panel={panel}
      panelLabel={w.customerPanel}
    />
  )
}

export default CustomersListView

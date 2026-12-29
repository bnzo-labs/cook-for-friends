import Link from "next/link"

import type { Lang, Strings } from "../frame/strings"
import { PANEL_HEADING, PanelHead, PanelMissing } from "../home/ClassPanel"
import { formatTime, monthDay, weekdayShort } from "../home/format"
import { PanelFocus } from "../home/PanelFocus"
import { PANEL_ORDERS, type CustomerPanelData } from "./customers-data"
import { money, type RecordWords } from "./record-words"

type Props = {
  data: CustomerPanelData | null
  /** The customer could not be read (not the same as a customer that does not exist). */
  loadFailed: boolean
  customerId: number
  closeHref: string
  admin: string
  lang: Lang
  t: Strings
  w: RecordWords
  /** The list title, for the way back from a missing customer. */
  backLabel: string
}

/** The right column when a customer is open. */
export function CustomerPanel({ data, loadFailed, customerId, closeHref, admin, lang, t, w, backLabel }: Props) {
  if (!data) {
    const n = w.customerNotFound
    return (
      <PanelMissing
        recordId={customerId}
        kind="customer"
        closeHref={closeHref}
        loadFailed={loadFailed}
        words={{ back: t.back, close: t.close, notFoundTitle: n.title, notFoundBody: n.body, notFoundBack: backLabel, loadFailedTitle: n.failedTitle, loadFailedBody: n.failedBody }}
      />
    )
  }

  const classHref = (id: number) => `${admin}/collections/sessions?class=${id}`
  const when = (day: string, startsAt: string) => `${weekdayShort(day, lang)} ${monthDay(day, lang)}, ${formatTime(startsAt, lang)}`
  const nothingComing = data.coming.length === 0 && data.waiting.length === 0
  return (
    <section className="cff-panel" aria-labelledby={PANEL_HEADING}>
      <PanelFocus recordId={customerId} kind="customer" headingId={PANEL_HEADING} />
      <PanelHead closeHref={closeHref} words={t} title={data.name || data.email} />

      <dl className="cff-facts is-wide">
        {data.email ? (
          <>
            <dt>{w.email}</dt>
            <dd><a href={`mailto:${data.email}`}>{data.email}</a></dd>
          </>
        ) : null}
        {data.phone ? (
          <>
            <dt>{w.phone}</dt>
            <dd><a href={`tel:${data.phone.replace(/[^\d+]/g, "")}`}>{data.phone}</a></dd>
          </>
        ) : null}
        {data.dietary ? (
          <>
            <dt>{w.dietary}</dt>
            <dd>{data.dietary}</dd>
          </>
        ) : null}
      </dl>

      <section className="cff-sec" aria-labelledby="cff-cust-coming">
        <h3 id="cff-cust-coming">{w.comingUp}</h3>
        {nothingComing ? (
          <p className="cff-soft">{w.nothingPlanned}</p>
        ) : (
          <ul className="cff-rows">
            {data.coming.map((c) => (
              <li key={`c-${c.classId}`}>
                <Link href={classHref(c.classId)} prefetch={false} scroll={false}>{c.courseTitle}</Link>
                <span className="cff-soft">{when(c.day, c.startsAt)}, {w.seatsLine(c.seats)}</span>
              </li>
            ))}
            {data.waiting.map((e) => (
              <li key={`w-${e.classId}`}>
                <Link href={classHref(e.classId)} prefetch={false} scroll={false}>{e.courseTitle}</Link>
                <span className="cff-soft">{when(e.day, e.startsAt)}. {w.waitingState[e.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="cff-sec" aria-labelledby="cff-cust-orders">
        <h3 id="cff-cust-orders">{w.orders} <span className="cff-soft">{data.orderCount}</span></h3>
        {data.orders.length === 0 ? (
          <p className="cff-soft">{w.noOrderYet}</p>
        ) : (
          <>
            {data.orderCount > PANEL_ORDERS ? <p className="cff-soft">{w.latestOrders(data.orders.length, data.orderCount)}</p> : null}
            <ul className="cff-rows is-split">
              {data.orders.map((o) => (
                <li key={o.id}>
                  <div>
                    <Link href={`${admin}/collections/orders?order=${o.id}`} prefetch={false} scroll={false}>{o.number}</Link>
                    <span className="cff-soft">{o.bought}, {monthDay(o.day, lang)}</span>
                  </div>
                  <div className="cff-rows__amount">
                    <span>{money(o.total)}</span>
                    {o.refunded > 0 ? <span className="cff-soft">{w.refundedOf(w.orderStatus[o.status === "refunded" ? "refunded" : "partial"], money(o.refunded))}</span> : null}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <p className="cff-panel__open">
        <Link href={`${admin}/collections/customers/${data.id}`} className="cff-btn is-lead" prefetch={false}>
          {w.openCustomer}
        </Link>
      </p>
    </section>
  )
}

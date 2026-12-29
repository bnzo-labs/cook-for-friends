import Link from "next/link"

import type { Lang, Strings } from "../frame/strings"
import { PANEL_HEADING, PanelHead, PanelMissing } from "../home/ClassPanel"
import { formatTime, longDate, monthDay } from "../home/format"
import { PanelFocus } from "../home/PanelFocus"
import type { OrderPanelData } from "./orders-data"
import { money, type RecordWords } from "./record-words"

type Props = {
  data: OrderPanelData | null
  /** The order could not be read (not the same as an order that does not exist). */
  loadFailed: boolean
  orderId: number
  closeHref: string
  admin: string
  lang: Lang
  t: Strings
  w: RecordWords
  /** The list title, for the way back from a missing order. */
  backLabel: string
}

/** The right column when an order is open. There is no refund here: refunds are a later step. */
export function OrderPanel({ data, loadFailed, orderId, closeHref, admin, lang, t, w, backLabel }: Props) {
  if (!data) {
    const n = w.orderNotFound
    return (
      <PanelMissing
        recordId={orderId}
        kind="order"
        closeHref={closeHref}
        loadFailed={loadFailed}
        words={{ back: t.back, close: t.close, notFoundTitle: n.title, notFoundBody: n.body, notFoundBack: backLabel, loadFailedTitle: n.failedTitle, loadFailedBody: n.failedBody }}
      />
    )
  }

  const c = data.customer
  const who = c ? c.name || c.email : ""
  // The email is said once: when it already is the customer's label, it has no row of its own.
  const showEmail = Boolean(data.email) && data.email !== who
  const phone = c?.phone ?? ""
  return (
    <section className="cff-panel" aria-labelledby={PANEL_HEADING}>
      <PanelFocus recordId={orderId} kind="order" headingId={PANEL_HEADING} />
      <PanelHead
        closeHref={closeHref}
        words={t}
        title={w.orderHeading(data.number)}
        sub={<><b>{money(data.total)}</b>, {w.orderStatus[data.status]}</>}
      />

      <dl className="cff-facts is-wide">
        {c ? (
          <>
            <dt>{w.customer}</dt>
            <dd><Link href={`${admin}/collections/customers?customer=${c.id}`} prefetch={false} scroll={false}>{who}</Link></dd>
          </>
        ) : null}
        {showEmail ? (
          <>
            <dt>{w.email}</dt>
            <dd><a href={`mailto:${data.email}`}>{data.email}</a></dd>
          </>
        ) : null}
        {phone ? (
          <>
            <dt>{w.phone}</dt>
            <dd><a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a></dd>
          </>
        ) : null}
      </dl>

      <section className="cff-sec" aria-label={w.bought}>
        <dl className="cff-facts is-wide">
          <dt>{w.bought}</dt>
          <dd>{data.bought}</dd>
          {data.classId !== null && data.day && data.startsAt ? (
            <>
              <dt>{w.classDate}</dt>
              <dd>
                <Link href={`${admin}/collections/sessions?class=${data.classId}`} prefetch={false} scroll={false}>{longDate(data.day, lang)}</Link>
              </dd>
              <dt>{w.time}</dt>
              <dd>{formatTime(data.startsAt, lang)}</dd>
            </>
          ) : null}
          <dt>{w.ordered}</dt>
          <dd>{monthDay(data.orderedDay, lang)}</dd>
        </dl>
      </section>

      {data.seats.length ? (
        <section className="cff-sec" aria-labelledby="cff-order-seats">
          <h3 id="cff-order-seats">{w.people} <span className="cff-soft">{data.seats.length}</span></h3>
          <ul className="cff-rows">
            {data.seats.map((s, i) => (
              <li key={i}>
                <span>{s.name || "—"}</span>
                {s.status !== "confirmed" ? <span className="cff-soft">{w.seatState[s.status]}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.refunds.length ? (
        <section className="cff-sec" aria-labelledby="cff-order-refunds">
          <h3 id="cff-order-refunds">{w.refunds}</h3>
          <ul className="cff-rows">
            {data.refunds.map((r, i) => (
              <li key={i}>{w.refundLine(money(r.amount), monthDay(r.day, lang))}</li>
            ))}
          </ul>
          <dl className="cff-facts is-wide">
            <dt>{w.kept}</dt>
            <dd><b>{money(data.kept)}</b></dd>
          </dl>
        </section>
      ) : null}

      <p className="cff-panel__open">
        <Link href={`${admin}/collections/orders/${data.id}`} className="cff-btn is-lead" prefetch={false}>
          {w.openOrder}
        </Link>
      </p>
      {data.receiptUrl ? (
        <p>
          <a href={data.receiptUrl} target="_blank" rel="noopener noreferrer">{w.receipt}</a>
        </p>
      ) : null}
    </section>
  )
}

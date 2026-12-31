import { DownloadSimple } from "@phosphor-icons/react/dist/ssr"
import { getTranslations } from "next-intl/server"

import { formatMoney } from "@/lib/storefront/format"
import type { OrderSummary } from "@/modules/commerce"
import type { Locale } from "@/modules/_shared"

import { formatOrderDate } from "./format"
import type { ReceiptLine } from "./receipt-lines"

export interface OrdersTableProps {
  orders: OrderSummary[]
  /** What each order bought, by order id. */
  lines: Record<string, ReceiptLine[]>
  locale: Locale
}

/** A receipt is only expected for an order that was paid. */
const EXPECTS_RECEIPT = new Set<OrderSummary["status"]>(["paid", "partially_refunded", "refunded"])

/**
 * Receipts as rows, newest first: the class and its date first, the total on the right, the order number quiet.
 * A normal paid order says nothing about its status; every other one says it in words.
 */
export async function OrdersTable({ orders, lines, locale }: OrdersTableProps) {
  const t = await getTranslations({ locale, namespace: "portal.receipts" })
  return (
    <ol className="acc-list" aria-label={t("title")}>
      {orders.map((order) => {
        const items = lines[String(order.id)] ?? []
        const paidOn = order.paidAt ? formatOrderDate(order.paidAt, locale) : null
        return (
          <li key={String(order.id)} className="acc-order" data-order-row data-order-number={order.number} data-status={order.status}>
            <div className="acc-order-main">
              {items.map((item, i) => (
                <div key={i} className="acc-order-item">
                  <h2 className="acc-name">{item.title}</h2>
                  <p className="acc-time">
                    {item.startsAt ? (
                      <>
                        <time dateTime={item.startsAt}>{t("class_on", { date: formatOrderDate(item.startsAt, locale) })}</time>
                        {item.places != null ? " · " : null}
                      </>
                    ) : null}
                    {item.places != null ? <span className="acc-nobreak">{t("places", { count: item.places })}</span> : null}
                  </p>
                </div>
              ))}
              {order.status !== "paid" ? (
                <p className="acc-status" data-order-status={order.status}>
                  {t(`status.${order.status}`)}
                </p>
              ) : null}
            </div>
            <div className="acc-order-side">
              <p className="acc-amount">
                <span className="sr-only">{t("total")} : </span>
                {formatMoney(order.total, locale)}
              </p>
              {order.hasReceipt ? (
                <a
                  href={`/api/orders/${encodeURIComponent(String(order.id))}/receipt`}
                  data-receipt-link
                  className="acc-receipt"
                >
                  <DownloadSimple aria-hidden="true" size={18} />
                  {t("download")}
                  <span className="sr-only"> {t("download_for", { number: order.number })}</span>
                </a>
              ) : EXPECTS_RECEIPT.has(order.status) ? (
                <span className="acc-receipt-wait" data-receipt-pending>
                  {t("preparing")}
                </span>
              ) : null}
            </div>
            <p className="acc-order-meta">
              {paidOn ? (
                <>
                  <time dateTime={order.paidAt ?? undefined} className="acc-nobreak">
                    {t("paid_on", { date: paidOn })}
                  </time>
                  {" · "}
                </>
              ) : null}
              <span className="acc-nobreak">{t("order_number", { number: order.number })}</span>
            </p>
          </li>
        )
      })}
    </ol>
  )
}

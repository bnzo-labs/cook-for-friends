import { DownloadSimple } from "@phosphor-icons/react/dist/ssr"
import { getTranslations } from "next-intl/server"

import { Badge } from "@/components/ui/badge"
import { formatMoney } from "@/lib/storefront/format"
import type { OrderSummary } from "@/modules/commerce"
import type { Locale } from "@/modules/_shared"

import { formatOrderDate } from "./format"

const STATUS_VARIANT = {
  paid: "ok",
  refunded: "neutral",
  partially_refunded: "low",
  cancelled: "danger",
  pending: "outline",
} as const

export interface OrdersTableProps {
  orders: OrderSummary[]
  locale: Locale
}

const cell = "md:table-cell md:px-3 md:py-4 md:first:pl-0 md:last:pr-0"
const head = "px-3 pb-3 text-sm font-medium first:pl-0 last:pr-0"

/**
 * Receipts table. Below `md` each row folds into two lines instead of scrolling
 * sideways; the explicit roles keep table semantics once `display` changes.
 */
export async function OrdersTable({ orders, locale }: OrdersTableProps) {
  const t = await getTranslations({ locale, namespace: "portal.receipts" })
  return (
    <table role="table" aria-label={t("title")} className="block w-full border-collapse text-left md:table">
      <thead role="rowgroup" className="sr-only md:not-sr-only md:table-header-group">
        <tr role="row" className="border-b border-border text-fg-muted">
          <th role="columnheader" scope="col" className={head}>{t("col_number")}</th>
          <th role="columnheader" scope="col" className={head}>{t("col_date")}</th>
          <th role="columnheader" scope="col" className={head}>{t("col_status")}</th>
          <th role="columnheader" scope="col" className={`${head} text-right`}>{t("col_total")}</th>
          <th role="columnheader" scope="col" className={`${head} text-right`}>{t("col_receipt")}</th>
        </tr>
      </thead>
      <tbody role="rowgroup" className="block border-t border-border md:table-row-group md:border-t-0">
        {orders.map((order) => (
          <tr
            role="row"
            key={String(order.id)}
            data-order-row
            data-order-number={order.number}
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-b border-border py-4 md:table-row md:py-0"
          >
            <th role="rowheader" scope="row" className={`${cell} order-1 break-all text-left font-bold text-fg md:break-normal`}>
              {order.number}
            </th>
            <td role="cell" className={`${cell} order-3 text-fg-muted`}>
              {order.paidAt ? <time dateTime={order.paidAt}>{formatOrderDate(order.paidAt, locale)}</time> : t("no_date")}
            </td>
            <td role="cell" className={`${cell} order-5`}>
              <Badge variant={STATUS_VARIANT[order.status]}>{t(`status.${order.status}`)}</Badge>
            </td>
            <td role="cell" className={`${cell} order-2 text-right font-bold tabular-nums text-fg`}>{formatMoney(order.total, locale)}</td>
            <td role="cell" className={`${cell} order-4 text-right`}>
              {order.hasReceipt ? (
                <a
                  href={`/api/orders/${encodeURIComponent(String(order.id))}/receipt`}
                  aria-label={t("download_aria", { number: order.number })}
                  data-receipt-link
                  className="inline-flex min-h-6 items-center gap-1.5 rounded-sm font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                >
                  <DownloadSimple aria-hidden="true" size={18} />
                  {t("download")}
                </a>
              ) : (
                <span className="text-sm text-fg-muted" data-receipt-pending>{t("preparing")}</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

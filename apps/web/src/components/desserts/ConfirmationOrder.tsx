import { getTranslations } from "next-intl/server"
import { formatMoney } from "@/lib/storefront/format"
import type { Locale } from "@/i18n/locales"
import type { DessertConfirmation } from "@/modules/desserts"
import { formatCalendarDate, formatClock } from "./dates"

/** The order as the customer ordered it, in the page language's formats. Server component. */
export async function ConfirmationOrder({ order, locale, chargeTaxes }: { chargeTaxes: boolean; order: DessertConfirmation; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "storefront.desserts" })
  const money = (cents: number) => formatMoney(cents, locale)
  const { window: slot } = order
  const hours = slot.start && slot.end ? ` (${formatClock(slot.start, locale)} – ${formatClock(slot.end, locale)})` : ""
  const delivery = order.method === "delivery"
  const settled = order.status !== "pending"
  const row = "flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
  return (
    <section
      aria-labelledby="dessert-order-heading"
      data-confirmation-order
      className="flex min-w-0 flex-col gap-5 rounded-card border border-border bg-surface p-6 shadow-card"
    >
      <h2 id="dessert-order-heading" className="font-display text-xl font-semibold text-fg" data-order-number>
        {order.number ? t("cf_order_number", { number: order.number }) : t("cf_items")}
      </h2>
      <ul aria-label={t("cf_items")} className="flex flex-col gap-2" data-order-lines>
        {order.lines.map((l, i) => (
          <li key={i} className="flex items-baseline justify-between gap-4 text-fg">
            <span className="min-w-0 break-words">
              {t("cf_item_qty", { name: [l.name, l.flavour, l.size].filter(Boolean).join(" · "), quantity: l.quantity })}
            </span>
            <span className="tabular-nums">{money(l.unitPrice * l.quantity)}</span>
          </li>
        ))}
      </ul>
      <dl className="flex flex-col gap-3 border-t border-border pt-4 text-fg">
        <div className={row}>
          <dt className="font-medium">{t("cf_method")}</dt>
          <dd data-order-method>{t(delivery ? "co_method_delivery" : "co_method_pickup")}</dd>
        </div>
        <div className={row}>
          <dt className="font-medium">{t("cf_date")}</dt>
          <dd data-order-date>{formatCalendarDate(order.date, locale)}</dd>
        </div>
        <div className={row}>
          <dt className="font-medium">{t("cf_window")}</dt>
          <dd data-order-window>
            {slot.label}
            {hours}
          </dd>
        </div>
        <div className={row}>
          <dt className="font-medium">{t(delivery ? "cf_delivery_address" : "cf_pickup_address")}</dt>
          <dd className="break-words sm:text-right" data-order-address>
            {delivery ? [order.address, order.postalCode].filter(Boolean).join(", ") : order.pickupAddress}
          </dd>
        </div>
      </dl>
      <dl className="flex flex-col gap-1 border-t border-border pt-4 text-fg">
        <div className="flex items-baseline justify-between gap-4">
          <dt>{t("subtotal")}</dt>
          <dd className="tabular-nums" data-order-subtotal>{money(order.subtotal)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt>{t("cf_delivery")}</dt>
          <dd className="tabular-nums" data-order-fee>{order.deliveryFee ? money(order.deliveryFee) : t("co_sum_nofee")}</dd>
        </div>
        {(chargeTaxes || order.tax > 0) && <div className="flex items-baseline justify-between gap-4">
          <dt>{t("cf_taxes")}</dt>
          <dd className="text-right tabular-nums" data-order-tax>
            {settled ? money(order.tax) : t("cf_taxes_pending")}
          </dd>
        </div>}
        <div className="flex items-baseline justify-between gap-4 pt-1 text-lg font-semibold">
          <dt>{t(settled || !chargeTaxes ? "cf_total" : "cf_total_before_taxes")}</dt>
          <dd className="font-display tabular-nums" data-order-total>{money(order.total)}</dd>
        </div>
      </dl>
    </section>
  )
}

import { getTranslations } from "next-intl/server"
import type { Locale } from "@/i18n/locales"
import type { PublicDessertSettings } from "@/modules/desserts"
import { formatCalendarDate } from "./dates"

/** Ordering-off notice, or the earliest pickup and delivery dates. A method with no date is left out. */
export async function Availability({ locale, settings }: { locale: Locale; settings: PublicDessertSettings }) {
  const t = await getTranslations({ locale, namespace: "storefront.desserts" })
  if (!settings.orderingOpen) {
    return (
      <div data-ordering-closed role="note" className="flex flex-col gap-1 rounded-card border border-border bg-surface-muted p-5">
        <p className="font-display text-lg font-semibold text-fg">{t("closed_title")}</p>
        <p className="text-fg">{t("closed_body")}</p>
      </div>
    )
  }
  const { pickup, delivery } = settings.earliest
  if (!pickup && !delivery) return null
  return (
    <div data-earliest className="flex flex-col gap-1 rounded-card border border-border bg-surface p-5">
      <p className="font-medium text-fg">{t("earliest_label")}</p>
      {pickup ? <p className="text-fg">{t("earliest_pickup", { date: formatCalendarDate(pickup, locale) })}</p> : null}
      {delivery ? <p className="text-fg">{t("earliest_delivery", { date: formatCalendarDate(delivery, locale) })}</p> : null}
    </div>
  )
}

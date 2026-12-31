import { getTranslations } from "next-intl/server"

import { OrdersTable, PageHeader, requirePortalCustomer } from "@/components/portal"
import { loadOrders } from "@/components/portal/data"
import { loadReceiptLines } from "@/components/portal/receipt-lines"
import { Link } from "@/i18n/navigation"
import { assertLocale } from "@/i18n/locale"
import type { Metadata } from "next"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "portal.receipts" })
  return { title: t("title"), robots: { index: false, follow: false } }
}

export default async function AccountReceiptsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = assertLocale((await params).locale)
  const customer = await requirePortalCustomer(locale, "/account/receipts")
  const [t, orders] = await Promise.all([getTranslations({ locale, namespace: "portal.receipts" }), loadOrders(customer.id)])
  const lines = await loadReceiptLines(orders, locale)

  return (
    <div className="flex flex-col">
      <PageHeader title={t("title")} flush />
      {orders.length > 0 ? (
        <OrdersTable orders={orders} lines={lines} locale={locale} />
      ) : (
        <div data-empty-state>
          <p className="acc-line">{t("empty")}</p>
          <Link href="/courses" className="cls-cta">
            {t("empty_cta")}
          </Link>
        </div>
      )}
    </div>
  )
}

import { getTranslations } from "next-intl/server"

import { PageHeader, requirePortalCustomer } from "@/components/portal"
import { ClassRows } from "@/components/portal/classes/ClassRows"
import { groupSeatsByClass } from "@/components/portal/classes/group-seats"
import { loadSeats } from "@/components/portal/data"
import { CertificatesSection } from "@/components/portal/history/CertificatesSection"
import { assertLocale } from "@/i18n/locale"
import { Link } from "@/i18n/navigation"
import type { Metadata } from "next"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "portal.history" })
  return { title: t("title"), robots: { index: false, follow: false } }
}

export default async function AccountHistoryPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = assertLocale((await params).locale)
  const customer = await requirePortalCustomer(locale, "/account/history")
  const [t, seats] = await Promise.all([getTranslations({ locale, namespace: "portal.history" }), loadSeats(customer.id, locale)])
  const { past } = groupSeatsByClass(seats.past)

  return (
    <div className="flex flex-col">
      <PageHeader title={t("title")} flush />
      <div className="acc-section" data-section="past">
        {past.length > 0 ? (
          <ClassRows groups={past} locale={locale} label={t("title")} />
        ) : (
          <div data-empty-state>
            <p className="acc-line">{t("empty")}</p>
            <Link href="/courses" className="cls-cta">
              {t("empty_cta")}
            </Link>
          </div>
        )}
      </div>
      <CertificatesSection customerId={customer.id} locale={locale} />
    </div>
  )
}

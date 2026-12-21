import { getTranslations } from "next-intl/server"

import { EmptyState, PageHeader, SeatList, requirePortalCustomer } from "@/components/portal"
import { loadSeats } from "@/components/portal/data"
import { CertificatesSection } from "@/components/portal/history/CertificatesSection"
import { assertLocale } from "@/i18n/locale"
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

  return (
    <div className="flex flex-col gap-12 lg:gap-16">
      <div>
        <PageHeader title={t("title")} intro={t("intro")} />
        {seats.past.length > 0 ? (
          <SeatList seats={seats.past} locale={locale} label={t("past_sessions")} itemHeading="h2" />
        ) : (
          <EmptyState title={t("empty_title")} body={t("empty_body")} ctaLabel={t("empty_cta")} ctaHref="/courses" />
        )}
      </div>
      <CertificatesSection customerId={customer.id} locale={locale} />
    </div>
  )
}

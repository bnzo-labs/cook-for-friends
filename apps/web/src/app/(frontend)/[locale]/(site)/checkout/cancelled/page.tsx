import { ClientMessages } from "@/i18n/ClientMessages"
import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { assertLocale } from "@/i18n/locale"
import { Container } from "@/components/layout"
import { ReleaseOnMount } from "@/components/storefront/booking/ReleaseOnMount"
import type { Metadata } from "next"
import "@/components/storefront/classes/classes.css"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.booking" })
  return { title: t("cancelled_meta_title"), robots: { index: false, follow: false } }
}

/** After a cancelled payment: same look as the class pages. The seats are released once, by ReleaseOnMount. */
export default async function CheckoutCancelledPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.booking" })
  return (
    <Container className="cls-section cls-page">
      <div className="cls-empty-state" data-after-payment="cancelled">
        <h1 className="cls-title">{t("cancelled_heading")}</h1>
        <ClientMessages locale={locale} scope="cancelled">
          <ReleaseOnMount />
        </ClientMessages>
        <Link href="/courses" className="cls-cta">
          {t("cancelled_back")}
        </Link>
      </div>
    </Container>
  )
}

import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { assertLocale } from "@/i18n/locale"
import { Container } from "@/components/layout"
import type { Metadata } from "next"
import "@/components/storefront/classes/classes.css"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.booking" })
  return { title: t("success_meta_title"), robots: { index: false, follow: false } }
}

/** After payment: the page column and type of the class pages; one heading, the sentences, one button. */
export default async function CheckoutSuccessPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.booking" })
  return (
    <Container className="cls-section cls-page">
      <div className="cls-empty-state" data-after-payment="success">
        <h1 className="cls-title">{t("success_heading")}</h1>
        <p className="cls-lead">{t("success_body")}</p>
        <p className="cls-lead">{t("success_guests")}</p>
        <Link href="/courses" className="cls-cta">
          {t("success_back")}
        </Link>
      </div>
    </Container>
  )
}

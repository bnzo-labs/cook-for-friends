import { ClientMessages } from "@/i18n/ClientMessages"
import { getTranslations } from "next-intl/server"

import { VerifyForm } from "@/components/portal"
import { Container } from "@/components/layout"
import { assertLocale } from "@/i18n/locale"
import type { Metadata } from "next"
import "@/components/storefront/classes/classes.css"
import "@/components/portal/portal.css"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "auth.verify" })
  // The URL carries the token: never index, never leak it through Referer.
  return { title: t("meta_title"), robots: { index: false, follow: false }, referrer: "no-referrer" }
}

export default async function VerifyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = assertLocale((await params).locale)
  const [t, sp] = await Promise.all([getTranslations({ locale, namespace: "auth.verify" }), searchParams])
  const token = typeof sp.token === "string" && sp.token.length > 0 ? sp.token : null

  return (
    <Container className="acc-page" aria-labelledby="verify-heading" as="section">
      <h1 id="verify-heading" className="acc-title">
        {t("title")}
      </h1>
      <p className="cls-lead">{t("intro")}</p>
      <div className="acc-auth">
        <ClientMessages locale={locale} scope="verify">
          <VerifyForm token={token} />
        </ClientMessages>
      </div>
    </Container>
  )
}

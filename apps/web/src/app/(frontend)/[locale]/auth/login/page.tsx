import { ClientMessages } from "@/i18n/ClientMessages"
import { getTranslations } from "next-intl/server"

import { LoginForm } from "@/components/portal"
import { Container } from "@/components/layout"
import { assertLocale } from "@/i18n/locale"
import type { Metadata } from "next"
import "@/components/storefront/classes/classes.css"
import "@/components/portal/portal.css"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "auth.login" })
  return { title: t("meta_title"), robots: { index: false, follow: false } }
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = assertLocale((await params).locale)
  const [t, sp] = await Promise.all([getTranslations({ locale, namespace: "auth.login" }), searchParams])
  const next = typeof sp.next === "string" ? sp.next : undefined

  return (
    <Container className="acc-page" aria-labelledby="login-heading" as="section">
      <h1 id="login-heading" className="acc-title">
        {t("title")}
      </h1>
      <p className="cls-lead">{t("intro")}</p>
      <div className="acc-auth">
        <ClientMessages locale={locale} scope="login">
          <LoginForm locale={locale} next={next} />
        </ClientMessages>
      </div>
    </Container>
  )
}

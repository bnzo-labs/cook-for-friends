import { ClientMessages } from "@/i18n/ClientMessages"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"

import { Container } from "@/components/layout"
import { WaitlistRemoveForm } from "@/components/storefront/waitlist/WaitlistRemoveForm"
import { assertLocale } from "@/i18n/locale"
import "@/components/storefront/classes/classes.css"
import "@/components/portal/portal.css"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.waitlist.remove" })
  // The URL carries the token: never index, never leak it through Referer.
  return { title: t("meta_title"), robots: { index: false, follow: false }, referrer: "no-referrer" }
}

/** GET only renders the confirm button: no DB call, no state change (mail scanners prefetch links). */
export default async function WaitlistRemovePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = assertLocale((await params).locale)
  const sp = await searchParams
  const token = typeof sp.token === "string" && sp.token.length > 0 ? sp.token : null

  return (
    <Container className="acc-page" aria-labelledby="waitlist-remove-heading" as="section">
      <ClientMessages locale={locale} scope="remove">
        <WaitlistRemoveForm token={token} />
      </ClientMessages>
    </Container>
  )
}

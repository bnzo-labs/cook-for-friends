import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"

import { ClientMessages } from "@/i18n/ClientMessages"
import { assertLocale } from "@/i18n/locale"
import { Container, Section } from "@/components/layout"
import { CakeQuoteForm } from "@/components/quotes"
import { buildPageMetadata, staticPaths } from "@/components/storefront/seo/metadata"
import { getCakeFormView } from "@/modules/quotes"

// Settings can change at any time in the admin and the form must reflect the on/off switch at once.
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const [t, tc] = await Promise.all([
    getTranslations({ locale, namespace: "quotes.page" }),
    getTranslations({ locale, namespace: "common" }),
  ])
  return buildPageMetadata({
    locale,
    paths: staticPaths("/cakes/quote"),
    title: t("meta_title"),
    description: t("meta_description"),
    siteName: tc("site_name"),
  })
}

/** First allowed event date: today (Montréal calendar) plus the minimum notice. */
function earliestDate(minNoticeDays: number, now = new Date()): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", dateStyle: "short" }).format(now)
  return new Date(Date.parse(today) + minNoticeDays * 86_400_000).toISOString().slice(0, 10)
}

export default async function CakeQuotePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = assertLocale((await params).locale)
  const [t, view] = await Promise.all([
    getTranslations({ locale, namespace: "quotes.page" }),
    getCakeFormView(locale),
  ])

  return (
    <Section spacing="default" aria-labelledby="cake-quote-heading">
      <Container width="prose" className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1
            id="cake-quote-heading"
            className="font-display text-(length:--text-2xl) font-semibold leading-(--leading-tight) text-fg"
          >
            {t("heading")}
          </h1>
          {view.enabled && view.intro ? <p className="text-fg-muted">{view.intro}</p> : null}
        </header>
        {view.enabled ? (
          <ClientMessages locale={locale} scope="cakeQuote">
            <CakeQuoteForm
              locale={locale}
              eventTypes={[...view.eventTypes]}
              minNoticeDays={view.minNoticeDays}
              minDate={earliestDate(view.minNoticeDays)}
              maxPhotos={view.maxPhotos}
              confirmationText={view.confirmationText}
            />
          </ClientMessages>
        ) : (
          <div
            data-cake-closed
            className="flex flex-col gap-3 rounded-card border border-border bg-surface p-6 shadow-card"
          >
            <h2 className="font-display text-xl font-semibold text-fg">{t("closed_title")}</h2>
            <p className="text-fg">{t("closed_body")}</p>
            {view.contactEmail ? (
              <p className="text-fg">
                {t("closed_contact")}{" "}
                <a className="font-medium text-primary underline underline-offset-4" href={`mailto:${view.contactEmail}`}>
                  {view.contactEmail}
                </a>
                .
              </p>
            ) : null}
          </div>
        )}
      </Container>
    </Section>
  )
}

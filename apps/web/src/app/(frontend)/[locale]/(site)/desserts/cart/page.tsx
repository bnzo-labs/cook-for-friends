import { getSiteSettings } from "@/modules/catalog"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { assertLocale } from "@/i18n/locale"
import { Container, Section } from "@/components/layout"
import { CartView } from "@/components/desserts/CartView"
import { toCatalogue } from "@/components/desserts/catalogue"
import { formatCalendarDate } from "@/components/desserts/dates"
import { toCheckoutSchedule } from "@/components/desserts/checkout-schedule"
import { readCartToken } from "@/modules/commerce"
import { getBookedCountsFor, getDessertSettings, getDesserts, getLatestOrderState } from "@/modules/desserts"

// The cart shows what is on sale right now.
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.desserts" })
  return { title: t("cart_meta_title"), robots: { index: false, follow: false } }
}

export default async function DessertCartPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = assertLocale((await params).locale)
  // The customer's own pending reservation is left out of the counts: after a cancelled payment
  // it would show their window as full, although the checkout accepts it.
  const token = readCartToken(await headers())
  const [site, desserts, settings, latest] = await Promise.all([
    getSiteSettings(),
    getDesserts(locale),
    getBookedCountsFor(token).then((booked) => getDessertSettings(locale, booked)),
    getLatestOrderState(token),
  ])
  const { pickup, delivery } = settings.earliest

  return (
    <Section spacing="tight" tone="bg">
      <Container>
        <CartView
          chargeTaxes={site.chargeTaxes}
          locale={locale}
          catalogue={toCatalogue(desserts)}
          orderingOpen={settings.orderingOpen}
          earliest={{
            pickup: pickup ? formatCalendarDate(pickup, locale) : null,
            delivery: delivery ? formatCalendarDate(delivery, locale) : null,
          }}
          schedule={toCheckoutSchedule(settings)}
          latest={latest}
        />
      </Container>
    </Section>
  )
}

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { assertLocale } from "@/i18n/locale"
import { Container, Section } from "@/components/layout"
import { CartView } from "@/components/desserts/CartView"
import { toCatalogue } from "@/components/desserts/catalogue"
import { formatCalendarDate } from "@/components/desserts/dates"
import { getBookedCounts, getDessertSettings, getDesserts } from "@/modules/desserts"

// The cart shows what is on sale right now.
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.desserts" })
  return { title: t("cart_meta_title"), robots: { index: false, follow: false } }
}

export default async function DessertCartPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = assertLocale((await params).locale)
  const [desserts, settings] = await Promise.all([
    getDesserts(locale),
    getBookedCounts().then((booked) => getDessertSettings(locale, booked)),
  ])
  const { pickup, delivery } = settings.earliest

  return (
    <Section spacing="tight" tone="bg">
      <Container>
        <CartView
          locale={locale}
          catalogue={toCatalogue(desserts)}
          orderingOpen={settings.orderingOpen}
          earliest={{
            pickup: pickup ? formatCalendarDate(pickup, locale) : null,
            delivery: delivery ? formatCalendarDate(delivery, locale) : null,
          }}
        />
      </Container>
    </Section>
  )
}

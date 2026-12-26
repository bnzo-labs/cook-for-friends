import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { assertLocale } from "@/i18n/locale"
import { Link } from "@/i18n/navigation"
import { Container, Section } from "@/components/layout"
import { buttonVariants } from "@/components/ui/button"
import { ConfirmationEffects } from "@/components/desserts/ConfirmationEffects"
import { ConfirmationOrder } from "@/components/desserts/ConfirmationOrder"
import { PendingPayment } from "@/components/desserts/PendingPayment"
import { getSiteSettings } from "@/modules/catalog"
import { readCartToken } from "@/modules/commerce"
import { getDessertConfirmation } from "@/modules/desserts"

// Personal data, and the order status changes after the customer arrives: never cached.
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.desserts" })
  return { title: t("cf_meta_title"), robots: { index: false, follow: false } }
}

export default async function DessertThankYouPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ session_id?: string | string[] }>
}) {
  const locale = assertLocale((await params).locale)
  const raw = (await searchParams).session_id
  const sessionId = typeof raw === "string" ? raw : null
  const token = readCartToken(await headers())
  const [t, order] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.desserts" }),
    getDessertConfirmation(sessionId, token, locale),
  ])
  const status = order?.status ?? "general"
  const contactEmail = status === "pending" ? (await getSiteSettings()).contactEmail : null

  return (
    <Section spacing="default" tone="bg">
      <Container width="prose">
        {/* Long emails, numbers and addresses must wrap instead of widening the page at 320 px. */}
        <div className="flex min-w-0 max-w-full flex-col items-start gap-6 [overflow-wrap:anywhere]" data-confirmation={status}>
          <h1 className="font-display text-(length:--text-2xl) font-semibold leading-(--leading-tight) text-fg">
            {t(`cf_heading_${status}`)}
          </h1>
          {order ? <ConfirmationEffects status={order.status} /> : null}
          {status === "general" ? <p className="text-lg text-fg">{t("cf_general_body")}</p> : null}
          {order?.status === "paid" ? (
            <p role="status" className="max-w-full text-lg text-fg" data-confirmation-email>
              {t("cf_paid_body", { email: order.email })}
            </p>
          ) : null}
          {order?.status === "pending" ? <PendingPayment contactEmail={contactEmail} /> : null}
          {order?.status === "refunded" ? (
            <p role="status" className="text-lg text-fg">
              {t("cf_refunded_body")}
            </p>
          ) : null}
          {order ? (
            <div className="w-full min-w-0">
              <ConfirmationOrder order={order} locale={locale} />
            </div>
          ) : null}
          <Link href="/desserts" className={buttonVariants({ variant: "primary", size: "lg" })}>
            {t("cf_back")}
          </Link>
        </div>
      </Container>
    </Section>
  )
}

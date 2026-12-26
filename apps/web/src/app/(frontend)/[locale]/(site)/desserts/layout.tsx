import { getTranslations } from "next-intl/server"
import { ClientMessages } from "@/i18n/ClientMessages"
import { assertLocale } from "@/i18n/locale"
import { Link } from "@/i18n/navigation"
import { Container } from "@/components/layout"
import { CartLink } from "@/components/desserts/CartLink"

/** Shared by the dessert list, detail and cart: a small bar with the way back and the cart link. */
export default async function DessertsLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.desserts" })
  return (
    <ClientMessages locale={locale} scope="desserts">
      <div className="border-b border-border bg-surface-muted">
        <Container className="flex min-h-14 items-center justify-between gap-3 py-1">
          <Link
            href="/desserts"
            className="inline-flex h-11 items-center rounded-control px-1 font-display text-lg font-semibold text-fg hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t("bar_label")}
          </Link>
          <CartLink />
        </Container>
      </div>
      {children}
    </ClientMessages>
  )
}

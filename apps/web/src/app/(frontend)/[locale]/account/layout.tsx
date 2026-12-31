import { ClientMessages } from "@/i18n/ClientMessages"
import { Toaster } from "@/components/ui/sonner"
import { getTranslations } from "next-intl/server"

import { AccountNav } from "@/components/portal"
import { loadOwnedCourses } from "@/components/portal/data"
import { Container } from "@/components/layout"
import { assertLocale } from "@/i18n/locale"
import { getCurrentCustomer } from "@/modules/identity"
import { headers } from "next/headers"
import "@/components/storefront/classes/classes.css"
import "@/components/portal/portal.css"

export const dynamic = "force-dynamic"

/**
 * Portal chrome. Auth is enforced per page by `requirePortalCustomer`, because a
 * layout cannot know its own pathname and the redirect must carry `next`. Layout
 * and page render in parallel; here a signed-out visitor just gets no menu
 * while the page issues the redirect.
 */
export default async function AccountLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = assertLocale((await params).locale)
  const customer = await getCurrentCustomer(await headers())
  const content = (
    <ClientMessages locale={locale} scope="account">
      {children}
      <Toaster />
    </ClientMessages>
  )
  if (!customer) return content
  const [t, owned] = await Promise.all([getTranslations({ locale, namespace: "portal.nav" }), loadOwnedCourses(customer.id, locale)])

  return (
    <Container className="acc-page">
      <div className="acc-top">
      <p className="acc-email" title={customer.email} data-account-email>
        {customer.email}
      </p>
      <AccountNav
        showOnline={owned.length > 0}
        labels={{
          nav: t("label"),
          classes: t("classes"),
          online: t("online"),
          history: t("history"),
          receipts: t("receipts"),
          profile: t("profile"),
          logout: t("logout"),
        }}
      />
      </div>
      <div className="acc-body">{content}</div>
    </Container>
  )
}

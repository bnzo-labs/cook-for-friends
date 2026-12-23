import { ClientMessages } from "@/i18n/ClientMessages"
import { Toaster } from "@/components/ui/sonner"
import { getTranslations } from "next-intl/server"

import { AccountNav } from "@/components/portal"
import { Container } from "@/components/layout"
import { assertLocale } from "@/i18n/locale"
import { getCurrentCustomer } from "@/modules/identity"
import { headers } from "next/headers"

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
  const t = await getTranslations({ locale, namespace: "portal.nav" })
  const name = [customer.firstName, customer.lastName].filter(Boolean).join(" ").trim()

  return (
    <Container className="py-6 lg:py-12">
      <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
        <aside className="min-w-0 lg:sticky lg:top-(--sticky-top) lg:self-start">
          <div className="mb-3 lg:mb-6 lg:px-3">
            {name ? <p className="truncate font-display text-lg font-medium leading-tight text-fg">{name}</p> : null}
            <p className="truncate text-sm text-fg-muted" title={customer.email} data-account-email>
              {customer.email}
            </p>
          </div>
          <AccountNav
            labels={{
              nav: t("label"),
              learning: t("group_learning"),
              account: t("group_account"),
              dashboard: t("dashboard"),
              courses: t("courses"),
              sessions: t("sessions"),
              history: t("history"),
              receipts: t("receipts"),
              profile: t("profile"),
              logout: t("logout"),
            }}
          />
        </aside>
        <div className="min-w-0">{content}</div>
      </div>
    </Container>
  )
}

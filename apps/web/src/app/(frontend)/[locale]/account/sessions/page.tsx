import { redirect } from "@/i18n/navigation"
import { assertLocale } from "@/i18n/locale"

export const dynamic = "force-dynamic"

/** The classes now live on the account home: old links and bookmarks keep working. */
export default async function AccountSessionsRedirect({ params }: { params: Promise<{ locale: string }> }) {
  const locale = assertLocale((await params).locale)
  redirect({ href: "/account", locale })
}

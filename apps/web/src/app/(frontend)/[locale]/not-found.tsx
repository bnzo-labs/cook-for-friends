import { getLocale, getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { Container, Section } from "@/components/layout"

/**
 * Localized "page not found": the site header and footer come from the locale layout.
 * One sentence and a link to the classes. Status 404 (set by Next for `notFound()`).
 * Hidden shop addresses land here too, at their own address (see proxy.ts).
 */
export default async function LocaleNotFound() {
  const locale = await getLocale()
  const t = await getTranslations({ locale, namespace: "layout.not_found" })

  return (
    <Section spacing="hero" tone="bg">
      <Container width="prose">
        <h1 className="text-2xl">{t("title")}</h1>
        <p className="mt-6">
          <Link
            href="/courses"
            className="inline-flex min-h-11 items-center text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
          >
            {t("link")}
          </Link>
        </p>
      </Container>
    </Section>
  )
}

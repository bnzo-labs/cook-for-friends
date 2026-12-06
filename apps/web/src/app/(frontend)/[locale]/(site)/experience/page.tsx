import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"

import { Experience } from "@/components/experience/Experience"
import { getExperienceData } from "@/components/experience/data"
import { assertLocale } from "@/i18n/locale"

export const revalidate = 60

/** W5 prototype: never indexed until it replaces the home page. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "experience" })
  return { title: t("meta_title"), description: t("meta_description"), robots: { index: false, follow: false } }
}

export default async function ExperiencePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = assertLocale((await params).locale)
  const data = await getExperienceData(locale)
  return <Experience locale={locale} data={data} />
}

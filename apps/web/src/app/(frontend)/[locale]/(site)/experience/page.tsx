import { getTranslations } from "next-intl/server"
import { getSiteSettings, listPublishedCourses } from "@/modules/catalog"
import { assertLocale } from "@/i18n/locale"
import { CourseCard } from "@/components/storefront/CourseCard"
import { CakeScroll } from "@/components/storefront/scroll/CakeScroll"
import { Section, Container } from "@/components/layout"
import type { Metadata } from "next"

/** Unlisted draft: not linked from the menu, footer or sitemap, and never indexed. */
export const revalidate = 300

const CLASSES_ID = "classes"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale: rawLocale } = await params
  const locale = assertLocale(rawLocale)
  const t = await getTranslations({ locale, namespace: "storefront.courses" })
  return {
    title: t("meta_title"),
    description: t("meta_description"),
    robots: { index: false, follow: false },
  }
}

export default async function ExperiencePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params
  const locale = assertLocale(rawLocale)

  const [courses, t, te, settings] = await Promise.all([
    listPublishedCourses(locale),
    getTranslations({ locale, namespace: "storefront.courses" }),
    getTranslations({ locale, namespace: "storefront.experience" }),
    getSiteSettings(),
  ])

  const formatLabel = { in_person: t("in_person"), online: t("online") } as const
  const levelLabel = {
    beginner: t("level_beginner"),
    intermediate: t("level_intermediate"),
    advanced: t("level_advanced"),
  } as const

  return (
    <>
      <CakeScroll
        description={te("scene_description")}
        skipLabel={te("skip_to_classes")}
        skipTargetId={CLASSES_ID}
      />

      <Section id={CLASSES_ID} tabIndex={-1} tone="bg" aria-labelledby="experience-classes-heading" className="focus:outline-none">
        <Container>
          <h1
            id="experience-classes-heading"
            className="mb-10 font-display text-2xl font-semibold leading-tight text-fg sm:text-hero"
          >
            {t("heading")}
          </h1>
          {courses.length === 0 ? (
            <p className="py-16 text-center text-fg-muted">{t("empty")}</p>
          ) : (
            <ul
              className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
              aria-label={t("heading")}
            >
              {courses.map((course) => (
                <li key={String(course.id)}>
                  <CourseCard
                    course={course}
                    locale={locale}
                    formatLabel={formatLabel}
                    levelLabel={levelLabel}
                    formatNextSession={(date) => t("next_session", { date })}
                    taxesLabel={settings.chargeTaxes ? t("taxes") : ""}
                    availableInFrenchLabel={t("available_in_french")}
                  />
                </li>
              ))}
            </ul>
          )}
        </Container>
      </Section>
    </>
  )
}

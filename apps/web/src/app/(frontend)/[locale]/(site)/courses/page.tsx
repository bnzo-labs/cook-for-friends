import { getTranslations } from "next-intl/server"
import { getSiteSettings, listPublishedCourses } from "@/modules/catalog"
import { assertLocale } from "@/i18n/locale"
import { CourseCard } from "@/components/storefront/CourseCard"
import { CourseFormatFilter } from "@/components/storefront/CourseFormatFilter"
import { Container } from "@/components/layout"
import { loadCourseDates } from "@/components/storefront/classes/load-course-dates"
import { buildPageMetadata, staticPaths } from "@/components/storefront/seo/metadata"
import { formatDayMonth } from "@/components/storefront/classes/class-rows"
import type { CourseFormat, Locale } from "@/modules/_shared"
import type { Metadata } from "next"
import "@/components/storefront/classes/classes.css"

// Places and next dates are read on every request: this page is never served from a cache.
export const dynamic = "force-dynamic"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale: rawLocale } = await params
  const locale = assertLocale(rawLocale)
  const t = await getTranslations({ locale, namespace: "storefront.courses" })
  const tc = await getTranslations({ locale, namespace: "common" })
  return buildPageMetadata({
    locale,
    paths: staticPaths("/courses"),
    title: t("meta_title"),
    description: t("meta_description"),
    siteName: tc("site_name"),
  })
}

function isValidFormat(v: unknown): v is CourseFormat {
  return v === "in_person" || v === "online"
}

export default async function CoursesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { locale: rawLocale } = await params
  const locale: Locale = assertLocale(rawLocale)
  const sp = await searchParams
  const rawFormat = Array.isArray(sp.format) ? sp.format[0] : sp.format

  const [published, t, tl, settings] = await Promise.all([
    listPublishedCourses(locale),
    getTranslations({ locale, namespace: "storefront.courses" }),
    getTranslations({ locale, namespace: "layout" }),
    getSiteSettings(),
  ])

  // The filter exists only when both kinds are published; with one kind the whole list shows.
  const hasInPerson = published.some((c) => c.format === "in_person")
  const hasOnline = published.some((c) => c.format === "online")
  const filterable = hasInPerson && hasOnline
  const format = filterable && isValidFormat(rawFormat) ? rawFormat : undefined
  const courses = format ? published.filter((c) => c.format === format) : published
  const dates = await loadCourseDates(courses)

  const dateLine = (course: (typeof courses)[number]): { text: string; full: boolean } => {
    if (course.format === "online") return { text: t("online"), full: false }
    const d = dates[String(course.id)]
    if (d?.kind === "next") return { text: t("next_open", { date: formatDayMonth(d.startsAt, locale) }), full: false }
    if (d?.kind === "full") return { text: t("all_full"), full: true }
    return { text: t("no_dates"), full: false }
  }

  return (
    <Container className="cls-section cls-page">
      <div className="cls-page-head">
        <h1 className="cls-title">{t("heading")}</h1>
        {filterable ? (
          <CourseFormatFilter
            current={format}
            labels={{
              aria: t("filter_label"),
              all: t("filter_all"),
              in_person: t("filter_in_person"),
              online: t("filter_online"),
            }}
          />
        ) : null}
      </div>

      {courses.length === 0 ? (
        <p className="cls-empty">{t("empty", { email: tl("footer.email") })}</p>
      ) : (
        <ul className="cls-cards" aria-label={t("heading")}>
          {courses.map((course, index) => {
            const line = dateLine(course)
            return (
              <li key={String(course.id)}>
                <CourseCard
                  course={course}
                  priority={index === 0}
                  locale={locale}
                  dateLine={line.text}
                  dateFull={line.full}
                  taxesLabel={settings.chargeTaxes ? t("taxes") : ""}
                  availableInFrenchLabel={t("available_in_french")}
                />
              </li>
            )
          })}
        </ul>
      )}
    </Container>
  )
}

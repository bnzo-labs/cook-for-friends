import { photoSizes } from "@/components/storefront/photo-sizes"
import { Suspense } from "react"
import { connection } from "next/server"
import { notFound, redirect } from "next/navigation"
import Image from "next/image"
import { getTranslations } from "next-intl/server"
import { getCourseCommerceRecord, getPublishedCourse, getSiteSettings } from "@/modules/catalog"
import type { CourseView } from "@/modules/catalog"
import { getAvailableSeats } from "@/modules/commerce"
import { Link, getPathname } from "@/i18n/navigation"
import { Skeleton } from "@/components/ui/skeleton"
import { classPrice } from "@/components/storefront/home/format"
import { assertLocale } from "@/i18n/locale"
import { LexicalRenderer } from "@/components/storefront/lexical/LexicalRenderer"
import { SessionList } from "@/components/storefront/SessionList"
import { loadSheetContext } from "@/components/storefront/classes/load-sheet-context"
import { Container } from "@/components/layout"
import { buildPageMetadata, slugPaths } from "@/components/storefront/seo/metadata"
import { findSlugsBySlugInAnyLocale, loadLocalizedSlugs } from "@/components/storefront/seo/slugs"
import { LocaleSlugs } from "@/components/layout/locale-slugs"
import { absoluteUrl, siteOrigin } from "@/components/storefront/seo/indexable"
import { JsonLd } from "@/components/storefront/seo/JsonLd"
import { buildCourseJsonLd, buildEventJsonLd } from "@/components/storefront/seo/schema-org"
import type { Locale } from "@/modules/_shared"
import type { Metadata } from "next"
import "@/components/storefront/classes/classes.css"

// Seat availability is live (no ISR): the session block below calls connection()
// so seat counts are never served from a stale cache.

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params
  const locale = assertLocale(rawLocale)
  const course = await getPublishedCourse(slug, locale)
  if (!course) return {}
  const [record, t] = await Promise.all([
    getCourseCommerceRecord(course.id),
    getTranslations({ locale, namespace: "common" }),
  ])
  // Slugs differ per locale; the commerce record carries both (fr fallback).
  const slugs = record?.slug ?? { fr: slug, en: slug }
  return buildPageMetadata({
    locale,
    paths: slugPaths("/courses/[slug]", {
      fr: slugs.fr || slug,
      en: slugs.en || slugs.fr || slug,
    }),
    title: course.seo.title ?? course.title,
    description: course.seo.description ?? course.summary,
    image: course.heroImageUrl,
    siteName: t("site_name"),
  })
}

/**
 * Live seat counts for one course's sessions. Dynamic on purpose: availability
 * must never come from a cached render.
 */
async function LiveSessionList({ course, locale }: { course: CourseView; locale: Locale }) {
  await connection()
  const [tc, context, counts] = await Promise.all([
    getTranslations({ locale, namespace: "common" }),
    loadSheetContext(locale),
    Promise.all(course.upcomingSessions.map(async (s) => [String(s.id), await getAvailableSeats(s.id)] as const)),
  ])
  const seatsById = new Map(counts)
  const events = course.upcomingSessions.map((session) =>
    buildEventJsonLd({
      course,
      session,
      availableSeats: seatsById.get(String(session.id)) ?? 0,
      locale,
      url: courseUrl(course, locale),
      providerName: tc("site_name"),
      providerUrl: siteOrigin(),
      image: course.heroImageUrl ? absoluteUrl(course.heroImageUrl) : null,
    }),
  )
  return (
    <>
      {events.length > 0 && <JsonLd data={events} />}
      <SessionList
        course={course}
        sessions={course.upcomingSessions}
        locale={locale}
        availability={Object.fromEntries(counts)}
        context={context}
      />
    </>
  )
}

/** Absolute canonical URL of a course in its locale (translated slug). */
function courseUrl(course: CourseView, locale: Locale): string {
  return absoluteUrl(
    getPathname({ locale, href: { pathname: "/courses/[slug]", params: { slug: course.slug } } }),
  )
}

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}) {
  const { locale: rawLocale, slug } = await params
  const locale = assertLocale(rawLocale)

  const [course, settings, t, tb, tcommon] = await Promise.all([
    getPublishedCourse(slug, locale),
    getSiteSettings(),
    getTranslations({ locale, namespace: "storefront" }),
    getTranslations({ locale, namespace: "storefront.booking" }),
    getTranslations({ locale, namespace: "common" }),
  ])

  if (!course) {
    // Another locale's slug: send to this locale's own slug; unknown slugs 404.
    const slugs = await findSlugsBySlugInAnyLocale("courses", slug)
    if (slugs && slugs[locale] !== slug) {
      redirect(getPathname({ locale, href: { pathname: "/courses/[slug]", params: { slug: slugs[locale] } } }))
    }
    notFound()
  }
  const localeSlugs = await loadLocalizedSlugs("courses", Number(course.id))

  const isInPerson = course.format === "in_person"
  // Level and duration show only when they are set, as plain words.
  const facts = [
    course.level ? t(`courses.level_${course.level}`) : null,
    course.durationMinutes ? `${course.durationMinutes} min` : null,
  ].filter((fact): fact is string => fact !== null)
  const photos = [
    ...(course.heroImageUrl ? [{ url: course.heroImageUrl, alt: course.title }] : []),
    ...course.gallery.map((img) => ({ url: img.url, alt: img.alt ?? "" })),
  ]

  return (
    <>
      <JsonLd
        data={buildCourseJsonLd({
          course,
          locale,
          url: courseUrl(course, locale),
          providerName: tcommon("site_name"),
          providerUrl: siteOrigin(),
          image: course.heroImageUrl ? absoluteUrl(course.heroImageUrl) : null,
        })}
      />
      <LocaleSlugs slugs={localeSlugs} />
      <Container className="cls-section cls-page">
        <header className="cls-course-head">
          <h1 className="cls-title">{course.title}</h1>
          {course.summary ? <p className="cls-lead">{course.summary}</p> : null}
          {facts.length > 0 ? <p className="cls-facts">{facts.join(" · ")}</p> : null}
          <p className="cls-price">
            {classPrice(course.price, locale)}
            {settings.chargeTaxes ? <span> {t("courses.taxes")}</span> : null}
          </p>
          {!isInPerson ? (
            <Link
              href={{ pathname: "/cart", query: { course: String(course.id) } }}
              aria-label={tb("buy_aria")}
              className="cls-cta"
            >
              {tb("buy")}
            </Link>
          ) : null}
        </header>

        {isInPerson ? (
          <Suspense fallback={<Skeleton className="h-48 w-full" />}>
            <LiveSessionList course={course} locale={locale} />
          </Suspense>
        ) : (
          <section aria-labelledby="lessons-heading" className="cls-dates">
            <h2 id="lessons-heading" className="cls-h2">
              {t("course_detail.lessons")}
            </h2>
            {course.lessons.length === 0 ? (
              <p className="cls-quiet">{t("course_detail.no_sessions")}</p>
            ) : (
              <ol className="cls-lessons">
                {course.lessons.map((lesson, i) => (
                  <li key={String(lesson.id)}>
                    <span className="cls-lesson-n">{String(i + 1).padStart(2, "0")}</span>
                    <span>{lesson.title}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {course.description ? (
          <div className="cls-prose">
            <LexicalRenderer doc={course.description} className="text-fg" />
          </div>
        ) : null}

        {photos.length > 0 ? (
          <div className="cls-photos">
            {photos.map((img, i) => (
              <div key={`${img.url}-${i}`} className="cls-photo">
                <Image
                  src={img.url}
                  alt={img.alt}
                  fill
                  priority={false}
                  sizes={photoSizes("calc(100vw - 40px)", { 640: "calc((100vw - 72px) / 2)", 1024: "calc(min(100vw, 1152px) / 3 - 40px)" })}
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        ) : null}
      </Container>
    </>
  )
}

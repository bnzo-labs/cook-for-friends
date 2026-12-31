import { getTranslations } from "next-intl/server"

import { CommunityBlock, OwnedCourseCard, PageHeader, requirePortalCustomer } from "@/components/portal"
import { ClassRows } from "@/components/portal/classes/ClassRows"
import { groupSeatsByClass } from "@/components/portal/classes/group-seats"
import { loadCancelContext } from "@/components/portal/sessions/cancel-data"
import { loadProgressByCourse } from "@/components/portal/dashboard/progress-data"
import { loadCommunityUrl, loadOwnedCourses, loadSeats } from "@/components/portal/data"
import { assertLocale } from "@/i18n/locale"
import { Link } from "@/i18n/navigation"
import type { Metadata } from "next"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "portal.classes" })
  return { title: t("title"), robots: { index: false, follow: false } }
}

export default async function AccountHomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = assertLocale((await params).locale)
  const customer = await requirePortalCustomer(locale, "/account")
  const [t, tp, courses, seats, communityUrl, progress] = await Promise.all([
    getTranslations({ locale, namespace: "portal.classes" }),
    getTranslations({ locale, namespace: "portal" }),
    loadOwnedCourses(customer.id, locale),
    loadSeats(customer.id, locale),
    loadCommunityUrl(),
    loadProgressByCourse(customer.id, locale),
  ])
  const { upcoming } = groupSeatsByClass(seats.upcoming)
  const cancel = await loadCancelContext(customer.id, locale, seats.upcoming)

  return (
    <div className="flex flex-col">
      <PageHeader title={t("title")} flush />

      <div data-section="classes" className="acc-section">
        {upcoming.length > 0 ? (
          <ClassRows groups={upcoming} locale={locale} label={t("title")} cancel={cancel} />
        ) : (
          <div data-empty-state>
            <p className="acc-line">{t("empty")}</p>
            <Link href="/courses" className="cls-cta">
              {t("empty_cta")}
            </Link>
          </div>
        )}
      </div>

      {courses.length > 0 ? (
        <section id="courses" aria-labelledby="online-heading" data-section="courses" className="acc-section">
          <h2 id="online-heading" className="acc-h2">
            {tp("nav.online")}
          </h2>
          <ul className="acc-online">
            {courses.map((course) => {
              const p = progress.get(String(course.id))
              return (
                <OwnedCourseCard
                  key={String(course.id)}
                  course={course}
                  openLabel={tp("courses.open")}
                  locale={locale}
                  progress={p ? { ...p, slug: course.slug } : undefined}
                  progressLabels={
                    p
                      ? {
                          summary: tp("dashboard.progress.summary", { completed: p.completedLessons, total: p.totalLessons }),
                          barLabel: tp("dashboard.progress.bar_label", { course: course.title }),
                          continue: tp("dashboard.progress.continue"),
                          start: tp("dashboard.progress.start"),
                          completedBadge: tp("dashboard.progress.completed"),
                          certificate: tp("dashboard.progress.certificate"),
                        }
                      : undefined
                  }
                />
              )
            })}
          </ul>
        </section>
      ) : null}

      {communityUrl ? <CommunityBlock url={communityUrl} locale={locale} /> : null}
    </div>
  )
}

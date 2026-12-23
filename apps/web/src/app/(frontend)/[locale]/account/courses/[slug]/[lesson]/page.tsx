import { ClientMessages } from "@/i18n/ClientMessages"
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"

import { CommentsSection } from "@/components/portal/comments"
import {
  CertificateCard,
  LessonHeading,
  LessonList,
  LessonStage,
  MaterialsList,
  PlayerForbidden,
  ProgressBar,
  lessonHasVideo,
  loadPlayer,
  requirePlayerCustomer,
} from "@/components/portal/player"
import { lessonListLabels, materialsLabels } from "@/components/portal/player/lesson-labels"
import { LexicalRenderer } from "@/components/storefront/lexical/LexicalRenderer"
import { assertLocale } from "@/i18n/locale"
import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import { getPublishedCourse } from "@/modules/catalog"

export const dynamic = "force-dynamic"

type Params = { locale: string; slug: string; lesson: string }

/** Text-only lessons: the text is the lesson, so it opens at reading size with a lead paragraph. */
const LEAD_TEXT = "text-lg [&>p:first-child]:font-display [&>p:first-child]:text-xl [&>p:first-child]:leading-snug"

const LESSON_ID = /^\d{1,12}$/

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params
  const locale = assertLocale(rawLocale)
  const [t, course] = await Promise.all([getTranslations({ locale, namespace: "portal" }), getPublishedCourse(slug, locale)])
  return {
    title: course ? t("player.meta_title", { title: course.title }) : t("meta_title"),
    robots: { index: false, follow: false },
  }
}

export default async function LessonPage({ params }: { params: Promise<Params> }) {
  const { locale: rawLocale, slug, lesson } = await params
  const locale = assertLocale(rawLocale)
  if (!LESSON_ID.test(lesson)) notFound()

  const customer = await requirePlayerCustomer(locale, {
    pathname: "/account/courses/[slug]/[lesson]",
    params: { slug, lesson },
  })
  const loaded = await loadPlayer(locale, customer.id, slug, lesson)
  if (loaded.kind === "forbidden") return <PlayerForbidden locale={locale} slug={slug} />

  const { player } = loaded
  const index = player.lessons.findIndex((l) => String(l.id) === lesson)
  const current = player.lessons[index]
  if (!current) notFound()
  const nextLesson = player.lessons[index + 1] ?? null
  const t = await getTranslations({ locale, namespace: "portal.player" })

  const textOnly = !lessonHasVideo(current.video?.status ?? null)
  const isEmpty = textOnly && !current.body && current.materials.length === 0

  return (
    <div className="flex flex-col gap-8" data-lesson={current.id}>
      <header className="flex flex-col items-start gap-5">
        <Link
          href={{ pathname: "/account/courses/[slug]", params: { slug: player.slug } }}
          className="inline-flex min-h-6 items-center gap-2 rounded-sm text-sm font-medium text-fg-muted transition-colors duration-(--duration-fast) hover:text-primary"
        >
          <ArrowLeft aria-hidden="true" size={18} />
          {t("back_to_course")}
        </Link>
        <div className="flex flex-col gap-1">
          <p className="font-medium text-primary">{t("lesson_number", { n: index + 1 })}</p>
          <LessonHeading key={String(current.id)}>{current.title}</LessonHeading>
        </div>
      </header>

      <ClientMessages locale={locale} scope="lesson">
        <LessonStage
          key={String(current.id)}
          lessonId={Number(current.id)}
          courseSlug={player.slug}
          title={current.title}
          videoStatus={current.video?.status ?? null}
          initialPositionSec={current.positionSec}
          initialCompleted={current.completed}
          nextLesson={nextLesson ? { id: Number(nextLesson.id), title: nextLesson.title } : null}
          hasCertificate={player.certificate !== null}
          aside={
            <section className="flex flex-col gap-5 xl:sticky xl:top-(--sticky-top)" aria-labelledby="course-aside-heading">
              <div className="flex flex-col gap-3 xl:px-3">
                <h2 id="course-aside-heading" className="font-display text-lg font-medium leading-tight text-fg">
                  {player.title}
                </h2>
                <ProgressBar
                  completed={player.progress.completed}
                  total={player.progress.total}
                  label={t("progress_bar_label")}
                  valueText={t("progress_label", { completed: player.progress.completed, total: player.progress.total })}
                />
              </div>
              <LessonList
                slug={player.slug}
                lessons={player.lessons}
                currentLessonId={String(current.id)}
                labels={lessonListLabels(t)}
              />
            </section>
          }
          footer={
            <>
              {player.certificate ? (
                <CertificateCard certificate={player.certificate} locale={locale} action={nextLesson ? "secondary" : "primary"} />
              ) : null}
              <CommentsSection lessonId={current.id} customerId={customer.id} locale={locale} />
            </>
          }
        >
          {current.body ? (
            <LexicalRenderer doc={current.body} className={cn("max-w-prose text-fg", textOnly && LEAD_TEXT)} />
          ) : null}
          {isEmpty ? <p className="max-w-prose text-fg-muted">{t("lesson_empty")}</p> : null}
          <MaterialsList materials={current.materials} heading={t("materials_heading")} labels={materialsLabels(t)} />
        </LessonStage>
      </ClientMessages>
    </div>
  )
}

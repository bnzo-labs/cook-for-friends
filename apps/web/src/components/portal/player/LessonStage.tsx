"use client"

import { ArrowRight, CheckCircle, Trophy } from "@phosphor-icons/react/dist/ssr"
import { useLocale, useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import type { Locale } from "@/modules/_shared"

import { certificatePdfHref } from "./certificate-link"
import { lessonHasVideo } from "./lesson-video"
import { useLessonProgress } from "./useLessonProgress"
import { VideoPlayer } from "./VideoPlayer"

export interface LessonStageProps {
  lessonId: number
  courseSlug: string
  title: string
  videoStatus: string | null
  initialPositionSec: number
  initialCompleted: boolean
  nextLesson: { id: number; title: string } | null
  /** The customer already holds a certificate: the server renders its card instead of the banner. */
  hasCertificate: boolean
  /** Lesson text and downloads, read before the completion control. */
  children?: React.ReactNode
  /** Course outline: beside the lesson on wide screens, right after it on small ones. */
  aside: React.ReactNode
  /** Certificate and discussion, under the lesson. */
  footer?: React.ReactNode
}

/**
 * One lesson: video across the full width when there is one, then the text, then the
 * completion control and the next step. Server-rendered parts come in as slots.
 */
export function LessonStage(props: LessonStageProps) {
  const t = useTranslations("portal.player")
  const locale = useLocale() as Locale
  const progress = useLessonProgress({
    lessonId: props.lessonId,
    initialCompleted: props.initialCompleted,
    errorMessage: t("progress_error"),
  })
  const done = progress.courseResult?.courseCompleted === true && !props.hasCertificate

  return (
    <div className="flex flex-col gap-8 lg:gap-10">
      {lessonHasVideo(props.videoStatus) ? (
        <VideoPlayer
          lessonId={props.lessonId}
          title={props.title}
          videoStatus={props.videoStatus}
          initialPositionSec={props.initialPositionSec}
          onSavePosition={progress.savePosition}
          onTrackPosition={progress.trackPosition}
          onEnded={() => void progress.markComplete()}
        />
      ) : null}

      <div className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_16rem] xl:grid-rows-[auto_1fr]">
        <div className="flex min-w-0 flex-col gap-8">
          {props.children}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-border pt-6">
            <Button
              type="button"
              variant={progress.completed ? "ghost" : "primary"}
              size={progress.completed ? "md" : "lg"}
              loading={progress.saving}
              disabled={progress.completed}
              aria-pressed={progress.completed}
              onClick={() => void progress.markComplete()}
              data-mark-complete
              // Completed is a result, not a greyed-out control: full-strength green, no box.
              className={progress.completed ? "px-0 font-bold text-seats-ok-fg disabled:opacity-100" : undefined}
            >
              {progress.completed ? <CheckCircle aria-hidden="true" size={24} weight="fill" /> : null}
              {progress.saving
                ? t("mark_complete_saving")
                : progress.completed
                  ? t("mark_complete_done")
                  : t("mark_complete")}
            </Button>
            {progress.completed && props.nextLesson !== null ? (
              <Button asChild size="lg" className="h-auto min-h-14 max-w-full justify-between gap-5 whitespace-normal py-2.5 pl-6 pr-5 text-left">
                <Link
                  href={{
                    pathname: "/account/courses/[slug]/[lesson]",
                    params: { slug: props.courseSlug, lesson: String(props.nextLesson.id) },
                  }}
                  data-next-lesson
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-medium leading-snug">{t("next_lesson")}</span>
                    <span className="font-display text-lg font-medium leading-tight">{props.nextLesson.title}</span>
                  </span>
                  <ArrowRight aria-hidden="true" size={22} weight="bold" />
                </Link>
              </Button>
            ) : null}
          </div>

          {done ? (
            <section
              role="status"
              data-course-complete
              className="flex flex-col gap-3 rounded-card bg-primary-light p-6"
            >
              <h2 className="flex items-center gap-2 font-display text-lg font-medium text-fg">
                <Trophy aria-hidden="true" size={22} weight="duotone" className="text-primary" />
                {t("course_complete_title")}
              </h2>
              {progress.courseResult?.certificateId ? (
                <>
                  <p className="text-fg">{t("course_complete_body")}</p>
                  <Button asChild className="self-start">
                    <a href={certificatePdfHref(progress.courseResult.certificateId, locale)} download data-certificate-download>
                      {t("certificate_download")}
                    </a>
                  </Button>
                </>
              ) : null}
            </section>
          ) : null}
        </div>

        <div className="xl:col-start-2 xl:row-span-2 xl:row-start-1">{props.aside}</div>

        {props.footer ? <div className="flex min-w-0 flex-col gap-12">{props.footer}</div> : null}
      </div>
    </div>
  )
}

import { Check } from "@phosphor-icons/react/dist/ssr"

import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import type { CoursePlayerView } from "@/modules/learning"

export interface LessonListProps {
  slug: string
  lessons: CoursePlayerView["lessons"]
  currentLessonId: string | null
  labels: {
    nav: string
    lessonNumber: (n: number) => string
    done: string
    todo: string
  }
}

/**
 * DESIGN_SPEC LessonList: the course as ordered steps on one line. Every row has the
 * same shape; only the marker (number or check) and the current fill change.
 * A `nav` with `aria-current="page"`.
 */
export function LessonList({ slug, lessons, currentLessonId, labels }: LessonListProps) {
  return (
    <nav aria-label={labels.nav} data-lesson-list>
      <ol className="flex flex-col gap-1">
        {lessons.map((lesson, index) => {
          const current = String(lesson.id) === currentLessonId
          const last = index === lessons.length - 1
          return (
            <li key={String(lesson.id)} className="relative">
              {last ? null : <span aria-hidden="true" className="absolute -bottom-4 left-[1.6875rem] top-11 w-px bg-border" />}
              <Link
                href={{
                  pathname: "/account/courses/[slug]/[lesson]",
                  params: { slug, lesson: String(lesson.id) },
                }}
                aria-current={current ? "page" : undefined}
                data-lesson-id={lesson.id}
                data-completed={lesson.completed ? "true" : "false"}
                className={cn(
                  "relative flex items-start gap-3.5 rounded-control p-3 text-fg",
                  "transition-[background-color] duration-(--duration-fast) ease-out",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  current ? "bg-primary-light" : "hover:bg-surface-muted",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold tabular-nums",
                    lesson.completed
                      ? "border-seats-ok-fg bg-seats-ok-fg text-primary-fg"
                      : current
                        ? "border-primary bg-surface text-primary"
                        : "border-border bg-surface text-fg-muted",
                  )}
                >
                  {lesson.completed ? <Check size={16} weight="bold" /> : index + 1}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm leading-snug text-fg-muted">{labels.lessonNumber(index + 1)}</span>
                  <span className={cn("leading-snug", current ? "font-bold text-primary-dark" : "font-medium")}>{lesson.title}</span>
                  <span className="sr-only">{lesson.completed ? labels.done : labels.todo}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

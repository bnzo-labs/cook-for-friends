import Image from "next/image"

import { BrandRings } from "@/components/layout/BrandRings"
import { Link } from "@/i18n/navigation"
import type { CourseCard } from "@/modules/catalog"
import type { Locale } from "@/modules/_shared"

import { CourseProgress, type CourseProgressData, type CourseProgressLabels } from "./dashboard/CourseProgress"

export interface OwnedCourseCardProps {
  course: CourseCard
  openLabel: string
  /** Learning progress for this course (W3-01b); absent on cards without data. */
  progress?: CourseProgressData
  progressLabels?: CourseProgressLabels
  locale?: Locale
}

/**
 * Online course the customer owns, as one wide row: photo, title, progress, next action.
 * The title link covers the row; the actions sit above it.
 */
export function OwnedCourseCard({ course, openLabel, progress, progressLabels, locale }: OwnedCourseCardProps) {
  return (
    <li
      data-owned-course
      data-course-id={course.id}
      className="group relative grid gap-5 py-6 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-7"
    >
      <div className="relative aspect-[16/9] overflow-hidden rounded-card bg-primary-light sm:aspect-[4/3]">
        {course.heroImageUrl ? (
          <Image
            src={course.heroImageUrl}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, 192px"
            className="object-cover transition-transform duration-(--duration-normal) ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <BrandRings className="absolute -bottom-1/2 -right-1/4 h-[130%]" />
        )}
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="font-display text-xl font-medium leading-tight text-fg">
            <Link
              href={{ pathname: "/account/courses/[slug]", params: { slug: course.slug } }}
              className="rounded-sm transition-colors duration-(--duration-fast) after:absolute after:inset-0 hover:text-primary"
            >
              {course.title}
            </Link>
          </h3>
          {course.summary ? <p className="line-clamp-2 text-fg-muted">{course.summary}</p> : null}
        </div>
        {progress && progressLabels && locale ? (
          <CourseProgress progress={progress} labels={progressLabels} openLabel={openLabel} locale={locale} />
        ) : (
          <span className="text-sm font-medium text-primary underline underline-offset-4">{openLabel}</span>
        )}
      </div>
    </li>
  )
}

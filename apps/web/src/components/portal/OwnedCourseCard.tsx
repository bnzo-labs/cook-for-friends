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
 * Online course the customer owns, as one row: title, progress, next action.
 * The title link covers the row; the actions sit above it.
 */
export function OwnedCourseCard({ course, openLabel, progress, progressLabels, locale }: OwnedCourseCardProps) {
  return (
    <li data-owned-course data-course-id={course.id} className="acc-course">
      <h3 className="acc-course-title">
        <Link href={{ pathname: "/account/courses/[slug]", params: { slug: course.slug } }}>{course.title}</Link>
      </h3>
      {course.summary ? <p className="acc-course-sum line-clamp-2">{course.summary}</p> : null}
      {progress && progressLabels && locale ? (
        <CourseProgress progress={progress} labels={progressLabels} openLabel={openLabel} locale={locale} />
      ) : (
        <span className="acc-quiet-link">{openLabel}</span>
      )}
    </li>
  )
}

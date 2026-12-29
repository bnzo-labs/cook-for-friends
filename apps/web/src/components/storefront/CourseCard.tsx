import { photoSizes } from "@/components/storefront/photo-sizes"
import Image from "next/image"
import { Link } from "@/i18n/navigation"
import { classPrice } from "./home/format"
import { BrandImageFallback } from "./BrandImageFallback"
import type { CourseCard as CourseCardData } from "@/modules/catalog"
import type { Locale } from "@/modules/_shared"
import "./classes/classes.css"

export interface CourseCardProps {
  course: CourseCardData
  locale: Locale
  /** What the card says about dates, already in words: next class, "full", "no dates", or "Online". */
  dateLine: string
  /** Every place is taken: the line is plain, not an invitation. */
  dateFull?: boolean
  /** "plus taxes" when the site charges taxes, else empty. */
  taxesLabel: string
  availableInFrenchLabel: string
  /** First card of the list: the likely LCP image, so load it eagerly. */
  priority?: boolean
}

/**
 * One course in the class list: photo (or the brand mark), name, price, next date.
 * The whole card is one link to the course page.
 */
export function CourseCard({
  course,
  locale,
  dateLine,
  dateFull = false,
  taxesLabel,
  availableInFrenchLabel,
  priority = false,
}: CourseCardProps) {
  const href = { pathname: "/courses/[slug]" as const, params: { slug: course.slug } }

  return (
    <article className="cls-card">
      <Link href={href} className="cls-card-link">
        <div className="cls-card-photo">
          {course.heroImageUrl ? (
            <Image
              src={course.heroImageUrl}
              alt=""
              fill
              priority={priority}
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : undefined}
              sizes={photoSizes("calc(100vw - 40px)", { 640: "calc(50vw - 44px)", 1024: "calc((min(100vw, 1152px) - 112px) / 3)" })}
              className="object-cover"
            />
          ) : (
            <BrandImageFallback priority={priority} tone="paper" />
          )}
        </div>
        <div className="cls-card-body">
          <h2 className="cls-card-title">{course.title}</h2>
          <p className="cls-card-price">
            {classPrice(course.price, locale)}
            {taxesLabel ? <span> {taxesLabel}</span> : null}
          </p>
          <p className={dateFull ? "cls-card-date full" : "cls-card-date"}>{dateLine}</p>
          {course.isLocaleFallback ? <p className="cls-card-date">{availableInFrenchLabel}</p> : null}
        </div>
      </Link>
    </article>
  )
}

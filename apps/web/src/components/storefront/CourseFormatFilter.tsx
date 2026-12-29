import { Link } from "@/i18n/navigation"
import type { CourseFormat } from "@/modules/_shared"
import "./classes/classes.css"

export interface CourseFormatFilterProps {
  current: CourseFormat | undefined
  labels: {
    aria: string
    all: string
    in_person: string
    online: string
  }
}

type Option = { value: CourseFormat | undefined; label: string }

/**
 * Course format filter: "all / in person / online".
 * Server-rendered links that set the `format` search param. The page shows it only when both
 * kinds are published, so with one kind there is nothing to filter.
 */
export function CourseFormatFilter({ current, labels }: CourseFormatFilterProps) {
  const options: Option[] = [
    { value: undefined, label: labels.all },
    { value: "in_person", label: labels.in_person },
    { value: "online", label: labels.online },
  ]

  return (
    <nav aria-label={labels.aria} className="cls-filter">
      {options.map((opt) => {
        const isActive = opt.value === current
        const href =
          opt.value === undefined
            ? ({ pathname: "/courses" as const } as never)
            : ({ pathname: "/courses" as const, query: { format: opt.value } } as never)

        return (
          <Link key={opt.value ?? "all"} href={href} aria-current={isActive ? "page" : undefined} className="cls-filter-link">
            {opt.label}
          </Link>
        )
      })}
    </nav>
  )
}

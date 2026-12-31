import { Link } from "@/i18n/navigation"

export interface EmptyStateProps {
  title: string
  body: string
  ctaLabel: string
  /** Where the CTA goes (always the catalog today). */
  ctaHref: "/courses"
}

/** A short message and one action, in the type of the public pages. */
export function EmptyState({ title, body, ctaLabel, ctaHref }: EmptyStateProps) {
  return (
    <div data-empty-state className="acc-empty">
      <h2 className="acc-h2">{title}</h2>
      <p className="acc-line acc-quiet">{body}</p>
      <Link href={ctaHref} className="cls-cta">
        {ctaLabel}
      </Link>
    </div>
  )
}

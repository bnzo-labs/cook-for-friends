import { BrandRings } from "@/components/layout/BrandRings"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"

export interface EmptyStateProps {
  title: string
  body: string
  ctaLabel: string
  /** Where the CTA goes (always the catalog today). */
  ctaHref: "/courses"
}

/** DESIGN_SPEC EmptyState: brand rings, message, one primary action. */
export function EmptyState({ title, body, ctaLabel, ctaHref }: EmptyStateProps) {
  return (
    <div
      data-empty-state
      className="relative isolate flex flex-col items-start gap-3 overflow-hidden rounded-card bg-surface-muted px-6 py-10 sm:px-10 sm:pr-56"
    >
      <BrandRings className="absolute -bottom-24 -right-16 -z-10 hidden size-64 sm:block" />
      <h2 className="font-display text-xl font-medium leading-tight text-fg">{title}</h2>
      <p className="max-w-prose text-fg-muted">{body}</p>
      <Button asChild className="mt-3">
        <Link href={ctaHref}>{ctaLabel}</Link>
      </Button>
    </div>
  )
}

import { cn } from "@/lib/utils"

export interface PageHeaderProps {
  title: string
  intro?: string
  id?: string
  /** Drop the bottom margin when the parent already spaces its children. */
  flush?: boolean
}

/** One h1 per portal page, in the size and weight of the public pages. Focus lands here on route change via main's tabIndex. */
export function PageHeader({ title, intro, id = "portal-heading", flush = false }: PageHeaderProps) {
  return (
    <header className={cn(flush ? "acc-head" : "mb-8 lg:mb-10")}>
      <h1 id={id} className="acc-title">
        {title}
      </h1>
      {intro ? <p className="cls-lead">{intro}</p> : null}
    </header>
  )
}

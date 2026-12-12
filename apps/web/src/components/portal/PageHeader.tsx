import { cn } from "@/lib/utils"

export interface PageHeaderProps {
  title: string
  intro?: string
  id?: string
  /** Drop the bottom margin when the parent already spaces its children. */
  flush?: boolean
}

/** One h1 per portal page. Focus lands here on route change via main's tabIndex. */
export function PageHeader({ title, intro, id = "portal-heading", flush = false }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-2", !flush && "mb-8 lg:mb-10")}>
      <h1 id={id} className="font-display text-(length:--text-2xl) font-medium leading-(--leading-tight) text-fg">
        {title}
      </h1>
      {intro ? <p className="max-w-prose text-fg-muted">{intro}</p> : null}
    </header>
  )
}

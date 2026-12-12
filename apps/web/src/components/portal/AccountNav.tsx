"use client"

import {
  BookOpen,
  CalendarBlank,
  ClockCounterClockwise,
  House,
  Receipt,
  SignOut,
  UserCircle,
} from "@phosphor-icons/react/dist/ssr"
import type { Icon } from "@phosphor-icons/react"
import { useEffect, useRef } from "react"

import { Link, usePathname } from "@/i18n/navigation"
import { cn } from "@/lib/utils"

type NavKey = "dashboard" | "courses" | "sessions" | "history" | "receipts" | "profile"
type NavHref =
  | "/account"
  | "/account/sessions"
  | "/account/history"
  | "/account/receipts"
  | "/account/profile"
  | { pathname: "/account"; hash: string }

export interface AccountNavProps {
  labels: Record<NavKey, string> & { nav: string; learning: string; account: string; logout: string }
}

const ITEMS: Record<NavKey, { href: NavHref; icon: Icon }> = {
  dashboard: { href: "/account", icon: House },
  courses: { href: { pathname: "/account", hash: "courses" }, icon: BookOpen },
  sessions: { href: "/account/sessions", icon: CalendarBlank },
  history: { href: "/account/history", icon: ClockCounterClockwise },
  receipts: { href: "/account/receipts", icon: Receipt },
  profile: { href: "/account/profile", icon: UserCircle },
}

const GROUPS: { id: "main" | "learning" | "account"; keys: NavKey[] }[] = [
  { id: "main", keys: ["dashboard"] },
  { id: "learning", keys: ["courses", "sessions", "history"] },
  { id: "account", keys: ["receipts", "profile"] },
]

const itemClass = (active: boolean) =>
  cn(
    "flex min-h-11 w-full items-center gap-3 whitespace-nowrap rounded-control px-3 text-sm",
    "transition-[background-color,color] duration-(--duration-fast) ease-out",
    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
    active ? "bg-primary-light font-bold text-primary-dark" : "font-medium text-fg hover:bg-surface-muted",
  )

/**
 * Account menu: grouped list on desktop, one scrollable row on small screens.
 * "My courses" is a section of the dashboard (`#courses`): it is never the current
 * page itself, but it is marked as the current section inside the course player.
 * Logout is a plain form POST (works without JS; the route checks Origin).
 */
export function AccountNav({ labels }: AccountNavProps) {
  const pathname = usePathname()
  const navRef = useRef<HTMLElement>(null)

  // Small screens: bring the current item into the row without moving the page.
  useEffect(() => {
    const nav = navRef.current
    const current = nav?.querySelector<HTMLElement>("[aria-current]")
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return
    const offset = current.getBoundingClientRect().left - nav.getBoundingClientRect().left
    nav.scrollLeft += offset - (nav.clientWidth - current.clientWidth) / 2
  }, [pathname])

  const currentFor = (key: NavKey): "page" | "true" | undefined => {
    if (key === "courses") return pathname.startsWith("/account/courses") ? "true" : undefined
    return pathname === ITEMS[key].href ? "page" : undefined
  }

  return (
    <nav
      ref={navRef}
      aria-label={labels.nav}
      className={cn(
        "-mx-4 flex gap-1 overflow-x-auto border-b border-border px-4 pb-2 sm:-mx-6 sm:px-6",
        "lg:mx-0 lg:flex-col lg:gap-6 lg:overflow-visible lg:border-b-0 lg:p-0",
      )}
    >
      {GROUPS.map((group) => (
        <div key={group.id} className="shrink-0">
          {group.id === "main" ? null : (
            <p id={`account-nav-${group.id}`} className="mb-1 hidden px-3 text-sm text-fg-muted lg:block">
              {labels[group.id]}
            </p>
          )}
          <ul aria-labelledby={group.id === "main" ? undefined : `account-nav-${group.id}`} className="flex gap-1 lg:flex-col lg:gap-0.5">
            {group.keys.map((key) => {
              const current = currentFor(key)
              const { href, icon: ItemIcon } = ITEMS[key]
              return (
                <li key={key}>
                  <Link href={href} aria-current={current} className={itemClass(current !== undefined)}>
                    <ItemIcon aria-hidden="true" size={20} weight={current ? "fill" : "regular"} className="shrink-0" />
                    {labels[key]}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      <form method="post" action="/api/auth/logout" className="shrink-0 lg:border-t lg:border-border lg:pt-4">
        <button type="submit" className={cn(itemClass(false), "cursor-pointer text-fg-muted hover:text-fg")}>
          <SignOut aria-hidden="true" size={20} className="shrink-0" />
          {labels.logout}
        </button>
      </form>
    </nav>
  )
}

"use client"

import { Link, usePathname } from "@/i18n/navigation"

type NavKey = "classes" | "online" | "history" | "receipts" | "profile"
type NavHref = "/account" | "/account/history" | "/account/receipts" | "/account/profile" | { pathname: "/account"; hash: string }

export interface AccountNavProps {
  labels: Record<NavKey, string> & { nav: string; logout: string }
  /** "Online" is listed only for someone who owns an online course. */
  showOnline: boolean
}

const ITEMS: { key: NavKey; href: NavHref }[] = [
  { key: "classes", href: "/account" },
  { key: "online", href: { pathname: "/account", hash: "courses" } },
  { key: "history", href: "/account/history" },
  { key: "receipts", href: "/account/receipts" },
  { key: "profile", href: "/account/profile" },
]

/**
 * Account menu: one list that wraps on small screens, so nothing scrolls sideways.
 * "Online" is a section of the account home (`#courses`): it is the current entry inside
 * a course, never on the home itself. The current entry is also underlined and heavier.
 * Sign out is a plain form POST (works without JS; the route checks Origin).
 */
export function AccountNav({ labels, showOnline }: AccountNavProps) {
  const pathname = usePathname()
  const currentFor = (key: NavKey, href: NavHref): "page" | "true" | undefined => {
    if (key === "online") return pathname.startsWith("/account/courses") ? "true" : undefined
    return pathname === href ? "page" : undefined
  }

  return (
    <nav aria-label={labels.nav} className="acc-menu">
      <ul>
        {ITEMS.filter((item) => item.key !== "online" || showOnline).map(({ key, href }) => (
          <li key={key}>
            <Link href={href} aria-current={currentFor(key, href)}>
              {labels[key]}
            </Link>
          </li>
        ))}
        <li className="acc-out">
          <form method="post" action="/api/auth/logout">
            <button type="submit">{labels.logout}</button>
          </form>
        </li>
      </ul>
    </nav>
  )
}

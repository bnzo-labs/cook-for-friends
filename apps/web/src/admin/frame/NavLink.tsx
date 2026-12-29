"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState, type ReactNode } from "react"

import { isCurrent, type MenuItem } from "./menu-model"

type Props = {
  item: Pick<MenuItem, "href" | "exact">
  className?: string
  children: ReactNode
  /** Mark current when the path is exactly this one, whatever the item says. */
  onlyExact?: boolean
}

/** A menu link that marks the current screen with `aria-current="page"`. */
export function NavLink({ item, className, children, onlyExact }: Props) {
  const pathname = usePathname() ?? ""
  const current = isCurrent({ id: "", label: "", ...item, exact: onlyExact ?? item.exact }, pathname)
  return (
    <Link href={item.href} className={className} aria-current={current ? "page" : undefined}>
      {children}
    </Link>
  )
}

/** The closed "More" group. It opens by itself when the current screen is one of its links. */
export function MoreGroup({ items, label }: { items: MenuItem[]; label: string }) {
  const pathname = usePathname() ?? ""
  const inside = items.some((i) => isCurrent(i, pathname))
  // A person's own open/close choice holds only on the screen where they made it.
  const [choice, setChoice] = useState<{ path: string; open: boolean } | null>(null)
  const open = choice && choice.path === pathname ? choice.open : inside
  return (
    <details className="cff-nav__more" open={open} onToggle={(e) => setChoice({ path: pathname, open: e.currentTarget.open })}>
      <summary>{label}</summary>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <NavLink item={item}>{item.label}</NavLink>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** The phone's bottom bar. "More" is current on every screen that has no tab of its own. */
export function PhoneTabs({ tabs, label }: { tabs: (MenuItem & { more?: boolean })[]; label: string }) {
  const pathname = usePathname() ?? ""
  const own = tabs.filter((t) => !t.more)
  const onOwn = own.some((t) => isCurrent(t, pathname))
  return (
    <nav className="cff-tabs" aria-label={label}>
      {tabs.map((t) => {
        const current = t.more ? !onOwn : isCurrent(t, pathname)
        return (
          <Link key={t.id} href={t.href} aria-current={current ? "page" : undefined}>
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}

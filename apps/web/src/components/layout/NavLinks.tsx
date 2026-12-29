"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { Link, usePathname } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import { navItems } from "./nav-items"

interface NavLinksProps {
  shop: boolean
  /** An online course is published: the Online link shows. */
  online: boolean
  orientation?: "horizontal" | "vertical"
  /** Called after a link is activated (used to close the mobile sheet). */
  onNavigate?: () => void
  className?: string
}

/**
 * Colours come from the surrounding bar (`currentColor`), so the same links read on the picture and on the light bar.
 * The address's `?format=online` decides which of Classes and Online is the current page, which only the browser
 * knows: until it does, the links show as on `/courses` with no filter.
 */
export function NavLinks(props: NavLinksProps) {
  return (
    <Suspense fallback={<NavLinksList {...props} onlineCurrent={false} />}>
      <NavLinksWithQuery {...props} />
    </Suspense>
  )
}

function NavLinksWithQuery(props: NavLinksProps) {
  const params = useSearchParams()
  return <NavLinksList {...props} onlineCurrent={params.get("format") === "online"} />
}

function NavLinksList({
  shop,
  online,
  onlineCurrent,
  orientation = "horizontal",
  onNavigate,
  className,
}: NavLinksProps & { onlineCurrent: boolean }) {
  const t = useTranslations("layout.nav")
  const pathname = usePathname()
  const vertical = orientation === "vertical"
  // On /courses?format=online the Online link is the current page, not Classes.
  const onlineActive = online && onlineCurrent && pathname === "/courses"
  const linkClass = (active: boolean) =>
    cn(
      "nav-link inline-flex min-h-11 items-center rounded-sm px-3 text-[0.9375rem] underline-offset-[6px] decoration-1",
      active ? "underline" : "hover:underline",
      vertical && "w-full px-0 text-2xl",
    )

  return (
    <ul className={cn("flex", vertical ? "flex-col gap-1" : "items-center", className)}>
      {navItems(shop, online).map((item) => {
        if (item.kind === "anchor") {
          return (
            <li key={item.labelKey}>
              <a
                href={`#${item.id}`}
                className={linkClass(false)}
                onClick={() => {
                  onNavigate?.()
                  // The sheet locks scrolling while it closes; scroll once it has.
                  setTimeout(() => document.getElementById(item.id)?.scrollIntoView(), 50)
                }}
              >
                {t(item.labelKey)}
              </a>
            </li>
          )
        }
        if (item.kind === "online") {
          return (
            <li key={item.labelKey}>
              <Link
                href={{ pathname: "/courses", query: { format: "online" } }}
                aria-current={onlineActive ? "page" : undefined}
                onClick={onNavigate}
                className={linkClass(onlineActive)}
              >
                {t(item.labelKey)}
              </Link>
            </li>
          )
        }
        const active =
          (pathname === item.href || pathname.startsWith(`${item.href}/`)) && !(item.href === "/courses" && onlineActive)
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={linkClass(active)}
            >
              {t(item.labelKey)}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

"use client"

import type { ComponentProps } from "react"
import { useParams } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { Link, usePathname } from "@/i18n/navigation"
import { locales, type Locale } from "@/i18n/locales"
import { cn } from "@/lib/utils"
import { paramsForLocale, useLocaleSlugs } from "./locale-slugs"

const SWITCH_KEY: Record<Locale, "switch_fr" | "switch_en"> = {
  fr: "switch_fr",
  en: "switch_en",
}

/** `FR · EN` text toggle. Keeps the current path when switching language. */
export function LocaleSwitcher({ className, label }: { className?: string; /** Set when a page shows two switchers: landmarks need distinct names. */ label?: string }) {
  const t = useTranslations("layout.locale")
  const current = useLocale()
  const pathname = usePathname()
  const params = useParams()
  // Pages with a translated slug (course, product) register it; others give null.
  const slugs = useLocaleSlugs()
  // Typed pathnames: dynamic routes need their params (next-intl documented pattern).
  const hrefFor = (locale: Locale): ComponentProps<typeof Link>["href"] => {
    const target = paramsForLocale(params, slugs, locale)
    // CMS pages have a concrete pathname, not a translated route template.
    if (Array.isArray(target.slug)) {
      return `/${target.slug.map(encodeURIComponent).join("/")}` as ComponentProps<typeof Link>["href"]
    }
    return { pathname, params: target } as ComponentProps<typeof Link>["href"]
  }

  return (
    <nav aria-label={label ?? t("label")} className={className}>
      <ul className="flex items-center text-sm font-medium tracking-wider">
        {locales.map((locale, index) => {
          const active = locale === current
          return (
            <li key={locale} className="flex items-center">
              {index > 0 ? (
                <span aria-hidden="true" className="locale-sep px-1 text-fg-subtle">
                  ·
                </span>
              ) : null}
              {active ? (
                <span aria-current="true" className="locale-current inline-flex min-h-11 items-center px-2 text-fg">
                  {locale.toUpperCase()}
                  <span className="sr-only"> — {t("current")}</span>
                </span>
              ) : (
                <Link
                  href={hrefFor(locale)}
                  locale={locale}
                  lang={locale}
                  hrefLang={locale}
                  aria-label={t(SWITCH_KEY[locale])}
                  className={cn(
                    "locale-link inline-flex min-h-11 items-center rounded-sm px-2 text-fg-muted transition-colors duration-(--duration-fast)",
                    "hover:text-primary active:translate-y-px",
                  )}
                >
                  {locale.toUpperCase()}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

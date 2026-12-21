"use client"

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import type { Locale } from "@/i18n/locales"

/** Per-locale slugs of the doc shown on the current page (course, product). */
export type LocaleSlugMap = Record<Locale, string>

interface LocaleSlugsContextValue {
  slugs: LocaleSlugMap | null
  setSlugs: (slugs: LocaleSlugMap | null) => void
}

const LocaleSlugsContext = createContext<LocaleSlugsContextValue>({
  slugs: null,
  setSlugs: () => {},
})

/** Wraps header + page so a page can tell the language switcher its translated slugs. */
export function LocaleSlugsProvider({ children }: { children: ReactNode }) {
  const [slugs, setSlugs] = useState<LocaleSlugMap | null>(null)
  const value = useMemo(() => ({ slugs, setSlugs }), [slugs])
  return <LocaleSlugsContext.Provider value={value}>{children}</LocaleSlugsContext.Provider>
}

/** Slugs registered by the current page, or `null` on pages without a localized slug. */
export function useLocaleSlugs(): LocaleSlugMap | null {
  return useContext(LocaleSlugsContext).slugs
}

/** Render on a page with a localized slug. Registers its slugs while mounted. */
export function LocaleSlugs({ slugs }: { slugs: LocaleSlugMap }) {
  const { setSlugs } = useContext(LocaleSlugsContext)
  const { fr, en } = slugs
  useEffect(() => {
    setSlugs({ fr, en })
    return () => setSlugs(null)
  }, [fr, en, setSlugs])
  return null
}

/**
 * Link params for the other locale: swaps `slug` for that locale's slug when the
 * page registered some, otherwise keeps the current params unchanged.
 */
export function paramsForLocale<P extends Record<string, unknown>>(
  params: P,
  slugs: LocaleSlugMap | null,
  locale: Locale,
): P {
  if (!slugs || !("slug" in params) || !slugs[locale]) return params
  return { ...params, slug: slugs[locale] }
}

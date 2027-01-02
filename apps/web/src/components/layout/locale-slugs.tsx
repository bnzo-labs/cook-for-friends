"use client"

import { useEffect, useSyncExternalStore } from "react"
import type { Locale } from "@/i18n/locales"

/** Per-locale slugs of the doc shown on the current page (course, product). */
export type LocaleSlugMap = Record<Locale, string>

// Tiny client-side store. No provider wraps the layout, so page content is never re-parented.
let current: LocaleSlugMap | null = null
const listeners = new Set<() => void>()

function publish(next: LocaleSlugMap | null) {
  current = next
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Slugs registered by the current page, or `null` on pages without a localized slug. */
export function useLocaleSlugs(): LocaleSlugMap | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  )
}

/** Render on a page with a localized slug. Registers its slugs while mounted; renders nothing. */
export function LocaleSlugs({ slugs }: { slugs: LocaleSlugMap }) {
  const { fr, en } = slugs
  useEffect(() => {
    publish({ fr, en })
    return () => publish(null)
  }, [fr, en])
  return null
}

/**
 * Link params for the other locale: swaps `slug` for that locale's slug when the
 * page registered some. A missing catch-all translation points home.
 */
export function paramsForLocale<P extends Record<string, unknown>>(
  params: P,
  slugs: LocaleSlugMap | null,
  locale: Locale,
): P {
  if (!("slug" in params)) return params
  if (Array.isArray(params.slug)) {
    // Stay on a valid destination even before LocaleSlugs mounts.
    const slug = slugs?.[locale]
    return { ...params, slug: slug ? slug.split("/") : [] }
  }
  if (!slugs?.[locale]) return params
  return { ...params, slug: slugs[locale] }
}

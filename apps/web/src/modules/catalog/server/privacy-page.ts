import { cache } from "react"
import type { Locale } from "@/i18n/locales"
import { getPayload } from "./payload"

export const PRIVACY_SLUGS = {
  fr: "politique-de-confidentialite",
  en: "privacy-policy",
} as const

// Share reads within a render, then check publication again on the next request.
export const getPrivacyPageHref = cache(async (locale: Locale): Promise<string | null> => {
  const slug = PRIVACY_SLUGS[locale]
  try {
    const payload = await getPayload()
    const { docs } = await payload.find({
      collection: "pages",
      locale,
      fallbackLocale: false,
      where: { and: [{ _status: { equals: "published" } }, { slug: { equals: slug } }] },
      select: { slug: true },
      depth: 0,
      limit: 1,
      pagination: false,
      overrideAccess: false,
    })
    return docs[0]?.slug === slug ? `/${locale}/${slug}` : null
  } catch (error) {
    console.error("Failed to read the published privacy page", locale, error)
    return null
  }
})

import type { Where } from "payload"
import { getPayload } from "@/lib/payload"
import { locales, defaultLocale, type Locale } from "@/i18n/locales"

/**
 * Per-locale slugs of one Payload doc (fr fallback when a locale has none),
 * so hreflang alternates point at each locale's own translated slug.
 */
export async function loadLocalizedSlugs(
  collection: "products" | "pages" | "courses",
  id: number,
): Promise<Record<Locale, string>> {
  const payload = await getPayload()
  const doc = await payload.findByID({
    collection,
    id,
    locale: "all",
    depth: 0,
    select: { slug: true },
    overrideAccess: true,
  })
  const all = (doc.slug ?? {}) as unknown as Partial<Record<Locale, string | null>>
  const fallback = all[defaultLocale] ?? ""
  return Object.fromEntries(
    locales.map((l) => [l, all[l]?.trim() ? (all[l] as string) : fallback]),
  ) as Record<Locale, string>
}

/**
 * Slugs of the published course/product whose slug in ANY locale equals `slug`
 * (used to redirect `/en/courses/<fr-slug>` to the English slug). `null` when
 * no published doc has that slug, so unknown slugs still 404.
 */
export async function findSlugsBySlugInAnyLocale(
  collection: "products" | "courses",
  slug: string,
): Promise<Record<Locale, string> | null> {
  const payload = await getPayload()
  const published: Where =
    collection === "courses"
      ? { _status: { equals: "published" } }
      : { status: { equals: "published" } }
  for (const locale of locales) {
    const res = await payload.find({
      collection,
      where: { and: [published, { slug: { equals: slug } }] },
      locale,
      fallbackLocale: false,
      depth: 0,
      limit: 1,
      pagination: false,
      select: { slug: true },
      overrideAccess: true,
    })
    const hit = res.docs[0]
    if (hit) return loadLocalizedSlugs(collection, hit.id as number)
  }
  return null
}

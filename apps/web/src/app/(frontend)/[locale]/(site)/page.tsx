import { getTranslations } from "next-intl/server"
import { getPayload } from "@/lib/payload"
import { assertLocale } from "@/i18n/locale"
import { HomeView } from "@/components/storefront/home/HomeView"
import { loadHomeClasses } from "@/components/storefront/home/load-classes"
import { FallbackHomePage } from "@/components/storefront/FallbackHomePage"
import { buildPageMetadata, staticPaths } from "@/components/storefront/seo/metadata"
import { pickHomePage } from "@/lib/storefront/pick-home-page"
import type { Metadata } from "next"
import type { Page } from "@/payload-types"

// Seat counts must be live: the home page is rendered on every request, never cached.
export const dynamic = "force-dynamic"

/** Map locale to its home page slug (see seed: accueil / home). */
const HOME_SLUG: Record<string, string> = { fr: "accueil", en: "home" }

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale: rawLocale } = await params
  const locale = assertLocale(rawLocale)
  const payload = await getPayload()
  const slug = HOME_SLUG[locale] ?? "home"

  const res = await payload.find({
    collection: "pages",
    where: {
      and: [{ _status: { equals: "published" } }, { slug: { equals: slug } }],
    },
    locale,
    fallbackLocale: "fr",
    depth: 1,
    limit: 1,
    pagination: false,
    overrideAccess: true,
    select: { title: true, seo: true },
  })

  const page = res.docs[0] as Page | undefined
  const t = await getTranslations({ locale, namespace: "common" })

  const image = page?.seo?.image
  return buildPageMetadata({
    locale,
    paths: staticPaths("/"),
    title: page?.seo?.title ?? t("site_name"),
    description: page?.seo?.description ?? t("tagline"),
    image: typeof image === "object" && image !== null ? image.url : null,
    siteName: t("site_name"),
  })
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale: rawLocale } = await params
  const locale = assertLocale(rawLocale)
  const payload = await getPayload()
  const slug = HOME_SLUG[locale] ?? "home"

  const [res, classes] = await Promise.all([
    payload.find({
      collection: "pages",
      where: {
        and: [{ _status: { equals: "published" } }, { slug: { equals: slug } }],
      },
      locale,
      fallbackLocale: "fr",
      depth: 2,
      limit: 1,
      pagination: false,
      overrideAccess: true,
    }),
    loadHomeClasses(locale),
  ])

  const page = pickHomePage(res.docs as Page[])

  if (!page) {
    // CMS home page doc is absent (e.g. staging with no seed content).
    // Render a minimal fallback so the route returns 200 instead of 404.
    return <FallbackHomePage locale={locale} classes={classes} />
  }

  return <HomeView locale={locale} blocks={page.layout ?? []} classes={classes} />
}

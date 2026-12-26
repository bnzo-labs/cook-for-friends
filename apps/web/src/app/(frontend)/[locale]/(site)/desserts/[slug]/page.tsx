import { cache } from "react"
import Image from "next/image"
import { notFound, redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { assertLocale } from "@/i18n/locale"
import { locales, type Locale } from "@/i18n/locales"
import { getPathname } from "@/i18n/navigation"
import { Container, Section } from "@/components/layout"
import { LocaleSlugs } from "@/components/layout/locale-slugs"
import { AddToCart } from "@/components/desserts/AddToCart"
import { Availability } from "@/components/desserts/Availability"
import { BrandImageFallback } from "@/components/storefront/BrandImageFallback"
import { photoSizes } from "@/components/storefront/photo-sizes"
import { buildPageMetadata, slugPaths } from "@/components/storefront/seo/metadata"
import { formatMoney } from "@/lib/storefront/format"
import { getBookedCounts, getDessertSettings, getDesserts, type PublicDessert } from "@/modules/desserts"

export const dynamic = "force-dynamic"

type Params = Promise<{ locale: string; slug: string }>

const bySlug = cache((locale: Locale, slug: string) => getDesserts(locale, slug).then((docs) => docs[0] ?? null))
const all = cache((locale: Locale) => getDesserts(locale))

/** This dessert's slug in each language (the current one when a language has none). */
async function slugsOf(dessert: PublicDessert, locale: Locale) {
  const entries = await Promise.all(
    locales.map(async (l) => [l, l === locale ? dessert.slug : ((await all(l)).find((d) => d.id === dessert.id)?.slug ?? dessert.slug)] as const),
  )
  return Object.fromEntries(entries) as Record<Locale, string>
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params
  const locale = assertLocale(rawLocale)
  const dessert = await bySlug(locale, slug)
  if (!dessert) return {}
  const [slugs, tc] = await Promise.all([slugsOf(dessert, locale), getTranslations({ locale, namespace: "common" })])
  return buildPageMetadata({
    locale,
    paths: slugPaths("/desserts/[slug]", slugs),
    title: dessert.title,
    description: dessert.description,
    image: dessert.images[0]?.url ?? null,
    siteName: tc("site_name"),
  })
}

export default async function DessertPage({ params }: { params: Params }) {
  const { locale: rawLocale, slug } = await params
  const locale = assertLocale(rawLocale)
  const dessert = await bySlug(locale, slug)
  if (!dessert) {
    // Another language's slug goes to this language's own slug. An unknown slug is a 404.
    for (const other of locales) {
      if (other === locale) continue
      const match = (await all(other)).find((d) => d.slug === slug)
      const own = match && (await all(locale)).find((d) => d.id === match.id)
      if (own) {
        redirect(getPathname({ locale, href: { pathname: "/desserts/[slug]", params: { slug: own.slug } } }))
      }
    }
    notFound()
  }

  const [t, settings, slugs] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.desserts" }),
    getBookedCounts().then((booked) => getDessertSettings(locale, booked)),
    slugsOf(dessert, locale),
  ])
  const [hero, ...more] = dessert.images
  const prices = dessert.variants.map((v) => v.price)
  const from = Math.min(...prices)
  const single = new Set(prices).size === 1

  return (
    <Section spacing="tight" tone="bg" aria-labelledby="dessert-heading">
      <LocaleSlugs slugs={slugs} />
      <Container className="flex flex-col gap-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,480px)_1fr]">
          <div className="flex min-w-0 flex-col gap-4" role="group" aria-label={t("photos_label", { name: dessert.title })}>
            <div className="relative aspect-square overflow-hidden rounded-card bg-surface-muted">
              {hero ? (
                <Image
                  src={hero.url}
                  alt={hero.alt ?? dessert.title}
                  fill
                  priority
                  sizes={photoSizes("calc(100vw - 32px)", { 640: "calc(100vw - 48px)", 1024: "480px" })}
                  className="object-cover"
                />
              ) : (
                <BrandImageFallback priority />
              )}
            </div>
            {more.length > 0 ? (
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {more.map((image) => (
                  <li key={image.url} className="relative size-20 shrink-0 overflow-hidden rounded-control">
                    <Image src={image.url} alt={image.alt ?? ""} fill sizes="80px" className="object-cover" />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <h1
              id="dessert-heading"
              className="break-words font-display text-2xl font-semibold leading-tight text-fg sm:text-hero"
            >
              {dessert.title}
            </h1>
            <p className="font-display text-xl font-semibold tabular-nums text-fg">
              {single ? formatMoney(from, locale) : t("from_price", { price: formatMoney(from, locale) })}
            </p>
            {dessert.description ? (
              <p className="max-w-[52ch] whitespace-pre-line leading-(--leading-body) text-fg-muted">
                {dessert.description}
              </p>
            ) : null}
            {dessert.allergens ? (
              <p data-allergens className="max-w-[52ch] text-fg">
                <span className="font-semibold">{t("allergens")} </span>
                {dessert.allergens}
              </p>
            ) : null}
            <Availability locale={locale} settings={settings} />
            {settings.orderingOpen ? (
              <AddToCart
                locale={locale}
                dessertId={dessert.id}
                title={dessert.title}
                variants={dessert.variants.flatMap((v) =>
                  v.id ? [{ id: v.id, flavour: v.flavour.name, size: v.size ?? null, price: v.price }] : [],
                )}
              />
            ) : null}
          </div>
        </div>
      </Container>
    </Section>
  )
}

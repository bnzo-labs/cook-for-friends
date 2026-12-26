import Image from "next/image"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { assertLocale } from "@/i18n/locale"
import { Link } from "@/i18n/navigation"
import { Container, Section } from "@/components/layout"
import { Availability } from "@/components/desserts/Availability"
import { BrandImageFallback } from "@/components/storefront/BrandImageFallback"
import { photoSizes } from "@/components/storefront/photo-sizes"
import { buildPageMetadata, staticPaths } from "@/components/storefront/seo/metadata"
import { formatMoney } from "@/lib/storefront/format"
import { getBookedCounts, getDessertSettings, getDesserts } from "@/modules/desserts"

// Prices, dates and the on/off switch change in the admin and must show at once.
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const [t, tc] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.desserts" }),
    getTranslations({ locale, namespace: "common" }),
  ])
  return buildPageMetadata({
    locale,
    paths: staticPaths("/desserts"),
    title: t("meta_title"),
    description: t("meta_description"),
    siteName: tc("site_name"),
  })
}

export default async function DessertsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = assertLocale((await params).locale)
  const [t, desserts, settings] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.desserts" }),
    getDesserts(locale),
    getBookedCounts().then((booked) => getDessertSettings(locale, booked)),
  ])

  return (
    <Section spacing="tight" tone="bg" aria-labelledby="desserts-heading">
      <Container className="flex flex-col gap-8">
        <h1
          id="desserts-heading"
          className="font-display text-2xl font-semibold leading-tight text-fg sm:text-hero"
        >
          {t("heading")}
        </h1>
        <Availability locale={locale} settings={settings} />
        {desserts.length === 0 ? (
          <div data-desserts-empty className="flex flex-col gap-2 py-12">
            <h2 className="font-display text-xl font-semibold text-fg">{t("empty_title")}</h2>
            <p className="text-fg-muted">{t("empty_body")}</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("heading")}>
            {desserts.map((dessert, index) => {
              const image = dessert.images[0]
              const prices = dessert.variants.map((v) => v.price)
              const from = formatMoney(Math.min(...prices), locale)
              const single = new Set(prices).size === 1
              return (
                <li key={dessert.id}>
                  <Link
                    href={{ pathname: "/desserts/[slug]", params: { slug: dessert.slug } }}
                    data-dessert-card={dessert.slug}
                    className="group flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card transition-[transform,box-shadow] duration-(--duration-normal) ease-out hover:-translate-y-0.5 hover:shadow-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <div className="relative aspect-square overflow-hidden bg-surface-muted">
                      {image ? (
                        <Image
                          src={image.url}
                          alt={image.alt ?? ""}
                          fill
                          priority={index === 0}
                          sizes={photoSizes("calc(100vw - 34px)", {
                            640: "calc(50vw - 38px)",
                            1024: "calc((min(100vw, 1152px) - 118px) / 3)",
                          })}
                          className="object-cover transition-transform duration-(--duration-normal) ease-out group-hover:scale-[1.02]"
                        />
                      ) : (
                        <BrandImageFallback />
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-5">
                      <h2 className="break-words font-display text-lg font-semibold leading-tight text-fg">
                        {dessert.title}
                      </h2>
                      {dessert.description ? (
                        <p className="line-clamp-3 text-fg-muted">{dessert.description}</p>
                      ) : null}
                      <p className="mt-auto pt-2 font-semibold text-fg">
                        {single ? from : t("from_price", { price: from })}
                      </p>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Container>
    </Section>
  )
}

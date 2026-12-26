import { getTranslations } from "next-intl/server"
import { getPayload } from "@/lib/payload"
import { assertLocale } from "@/i18n/locale"
import { ProductCard, type ProductCardData } from "@/components/storefront/ProductCard"
import { Section, Container } from "@/components/layout"
import { Link } from "@/i18n/navigation"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { buildPageMetadata, staticPaths } from "@/components/storefront/seo/metadata"
import type { Metadata } from "next"
import type { Media, Product } from "@/payload-types"

export const revalidate = 300

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale: rawLocale } = await params
  const locale = assertLocale(rawLocale)
  const t = await getTranslations({ locale, namespace: "storefront.products" })
  const tc = await getTranslations({ locale, namespace: "common" })
  return buildPageMetadata({
    locale,
    paths: staticPaths("/products"),
    title: t("meta_title"),
    description: t("meta_description"),
    siteName: tc("site_name"),
  })
}

function toProductCard(doc: Product): ProductCardData {
  const firstImage =
    doc.images?.[0] != null && typeof doc.images[0] === "object"
      ? (doc.images[0] as Media)
      : null

  return {
    id: doc.id,
    title: doc.title,
    slug: doc.slug,
    description: doc.description ?? null,
    imageUrl: firstImage?.url ?? null,
    imageAlt: firstImage?.alt ?? null,
    priceDisplay: doc.priceDisplay ?? null,
    externalUrl: doc.externalUrl ?? null,
  }
}

export default async function ProductsPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale: rawLocale } = await params
  const locale = assertLocale(rawLocale)

  const [payload, t, tq, td] = await Promise.all([
    getPayload(),
    getTranslations({ locale, namespace: "storefront.products" }),
    getTranslations({ locale, namespace: "quotes.page" }),
    getTranslations({ locale, namespace: "storefront.desserts" }),
  ])

  const res = await payload.find({
    collection: "products",
    where: { status: { equals: "published" } },
    locale,
    fallbackLocale: "fr",
    depth: 1,
    limit: 100,
    pagination: false,
    overrideAccess: true,
  })

  const products = res.docs as Product[]

  return (
    <>
      <Section spacing="tight" tone="bg">
        <Container>
          <h1 className="font-display text-2xl font-semibold leading-tight text-fg sm:text-hero">
            {t("heading")}
          </h1>
        </Container>
      </Section>

      <Section spacing="tight" tone="muted" aria-labelledby="cake-quote-cta">
        <Container className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="cake-quote-cta" className="font-display text-xl font-semibold text-fg">
              {tq("cta_title")}
            </h2>
            <p className="text-fg-muted">{tq("cta_body")}</p>
          </div>
          <Link
            href="/cakes/quote"
            className={cn(buttonVariants({ variant: "cta" }), "self-start")}
          >
            {tq("cta_link")}
          </Link>
        </Container>
      </Section>

      <Section spacing="tight" tone="muted" aria-labelledby="desserts-cta">
        <Container className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="desserts-cta" className="font-display text-xl font-semibold text-fg">
              {td("cta_title")}
            </h2>
            <p className="text-fg-muted">{td("cta_body")}</p>
          </div>
          <Link href="/desserts" className={cn(buttonVariants({ variant: "cta" }), "self-start")}>
            {td("cta_link")}
          </Link>
        </Container>
      </Section>

      <Section tone="bg">
        <Container>
          {products.length === 0 ? (
            <p className="py-16 text-center text-fg-muted">{t("empty")}</p>
          ) : (
            <ul
              className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
              aria-label={t("heading")}
            >
              {products.map((product) => (
                <li key={product.id}>
                  <ProductCard
                    product={toProductCard(product)}
                    visitLabel={t("visit")}
                  />
                </li>
              ))}
            </ul>
          )}
        </Container>
      </Section>
    </>
  )
}

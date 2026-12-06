import { getPayload } from "@/lib/payload"
import { getPublishedCourse, listPublishedCourses } from "@/modules/catalog"
import { getAvailableSeats } from "@/modules/commerce"
import type { CourseFormat, Locale } from "@/modules/_shared"
import type { Course, Product } from "@/payload-types"

export type ExperienceProduct = {
  id: number
  slug: string
  title: string
  tagline: string | null
  description: string | null
  priceDisplay: string | null
  priceFromCents: number | null
  externalUrl: string | null
  /** Course that teaches this technique ("Learn to make this"). */
  learn: { slug: string; title: string } | null
}

export type ExperienceClass = {
  id: number
  slug: string
  title: string
  summary: string | null
  format: CourseFormat
  priceCents: number
  durationMinutes: number | null
  nextSession: { startsAt: string; endsAt: string; seatsLeft: number; capacity: number; venue: string | null } | null
}

export type ExperienceData = {
  cakes: ExperienceProduct[]
  desserts: ExperienceProduct[]
  classes: ExperienceClass[]
}

type CategorizedProduct = ExperienceProduct & { category: Product["category"] }

function toProduct(doc: Product): CategorizedProduct {
  const course = typeof doc.techniqueCourse === "object" && doc.techniqueCourse !== null ? (doc.techniqueCourse as Course) : null
  return {
    category: doc.category,
    id: doc.id,
    slug: doc.slug,
    title: doc.title,
    tagline: doc.tagline ?? null,
    description: doc.description ?? null,
    priceDisplay: doc.priceDisplay ?? null,
    priceFromCents: doc.priceFrom ?? null,
    externalUrl: doc.externalUrl ?? null,
    learn: course && course.status === "published" ? { slug: course.slug, title: course.title } : null,
  }
}

async function loadProducts(locale: Locale): Promise<CategorizedProduct[]> {
  const payload = await getPayload()
  const res = await payload.find({
    collection: "products",
    where: { status: { equals: "published" } },
    sort: "sortOrder",
    locale,
    fallbackLocale: "fr",
    depth: 1,
    limit: 50,
    pagination: false,
    overrideAccess: true,
  })
  return (res.docs as Product[]).map(toProduct)
}

async function loadClasses(locale: Locale): Promise<ExperienceClass[]> {
  const cards = await listPublishedCourses(locale)
  return Promise.all(
    cards.map(async (c) => {
      let nextSession: ExperienceClass["nextSession"] = null
      if (c.format === "in_person") {
        const view = await getPublishedCourse(c.slug, locale)
        const s = view?.upcomingSessions[0]
        if (s) {
          nextSession = {
            startsAt: s.startsAt,
            endsAt: s.endsAt,
            capacity: s.capacity,
            seatsLeft: await getAvailableSeats(s.id),
            venue: s.location.name,
          }
        }
      }
      return {
        id: Number(c.id),
        slug: c.slug,
        title: c.title,
        summary: c.summary,
        format: c.format,
        priceCents: c.price.amount,
        durationMinutes: c.durationMinutes,
        nextSession,
      }
    }),
  )
}

/** Everything the experience page needs, in parallel. Cake/dessert split by `products.category`. */
export async function getExperienceData(locale: Locale): Promise<ExperienceData> {
  const [products, classes] = await Promise.all([loadProducts(locale), loadClasses(locale)])
  const strip = ({ category: _c, ...p }: CategorizedProduct): ExperienceProduct => p
  return {
    cakes: products.filter((p) => p.category === "cake").map(strip),
    desserts: products.filter((p) => p.category === "dessert").map(strip),
    classes,
  }
}

import { getPayload } from "@/lib/payload"
import type { Locale } from "@/i18n/locales"
import type { Dessert, DessertSetting } from "@/payload-types"
import { availableDates, type BookedCounts } from "./schedule"

export function publicDessert(doc: Dessert) {
  const { id, slug, title, description, allergens } = doc
  const variants = doc.variants.flatMap(({ id, flavour, active, size, price }) =>
    active && typeof flavour === "object" && flavour?.active
      ? [{ id, flavour: { id: flavour.id, name: flavour.name }, size, price }]
      : [],
  )
  if (doc.status !== "published" || !variants.length) return null
  const images =
    doc.images?.flatMap((image) =>
      typeof image === "object" && image?.url ? [{ url: image.url, alt: image.alt }] : [],
    ) ?? []
  return { id, slug, title, description, allergens, variants, images }
}

export function publicSettings(settings: DessertSetting, booked: BookedCounts, now: Date) {
  const dates = availableDates(settings, booked, now)
  const earliest = { pickup: dates.pickup[0]?.date ?? null, delivery: dates.delivery[0]?.date ?? null }
  if (!settings.orderingOpen) return { orderingOpen: false, earliest } as const
  const { pickupAddress, deliveryFee, minimumOrder, refundNoticeHours, showHours, deliveryArea } = settings
  const display = (days: typeof dates.delivery) =>
    days.map(({ date, windows }) => ({
      date,
      windows: windows.map(({ key, label, start, end }) => ({
        key,
        label: label?.trim() || key,
        ...(showHours && { start, end }),
      })),
    }))
  return {
    orderingOpen: true,
    earliest,
    pickupAddress,
    deliveryFee,
    minimumOrder,
    refundNoticeHours,
    showHours,
    deliveryArea,
    pickup: display(dates.pickup),
    delivery: display(dates.delivery),
  } as const
}

export async function getDessertSettings(locale: Locale, booked: BookedCounts, now = new Date()) {
  const payload = await getPayload()
  try {
    return publicSettings(await payload.findGlobal({ slug: "dessert-settings", locale, depth: 0 }), booked, now)
  } catch (err) {
    payload.logger.error({ err }, "Failed to load dessert settings")
    throw err
  }
}

export async function getDesserts(locale: Locale, slug?: string) {
  const payload = await getPayload()
  try {
    const { docs } = await payload.find({
      collection: "desserts",
      locale,
      depth: 1,
      pagination: false,
      sort: "title",
      where: { status: { equals: "published" }, ...(slug !== undefined && { slug: { equals: slug } }) },
    })
    return docs.map(publicDessert).filter((doc) => doc !== null)
  } catch (err) {
    payload.logger.error({ err }, "Failed to load desserts")
    throw err
  }
}

import type { Payload } from "payload"
import { defaults } from "./collections/settings"

export async function seedDesserts(payload: Payload) {
  if (!process.env.TEST_DATABASE_URL || process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL) return
  const collection = "desserts"
  const slug = "marquesa"
  const existing = await payload.find({ collection, locale: "fr", where: { slug: { equals: slug } }, limit: 1 })
  if (!existing.totalDocs) {
    const variants = []
    for (const [name, english] of [
      ["Chocolat", "Chocolate"],
      ["Fruit de la passion", "Passion fruit"],
    ] as const) {
      const collection = "dessert-flavours"
      const { docs } = await payload.find({
        collection,
        locale: "fr",
        where: { name: { equals: name } },
        limit: 1,
      })
      const flavour = docs[0] ?? (await payload.create({ collection, locale: "fr", data: { name, active: true } }))
      if (!docs.length) await payload.update({ collection, id: flavour.id, locale: "en", data: { name: english } })
      variants.push({ flavour: flavour.id, price: 3500, active: true })
    }
    const title = "Marquesa"
    const { id } = await payload.create({
      collection,
      locale: "fr",
      data: {
        title,
        slug,
        description: "Marquesa au chocolat ou au fruit de la passion.",
        variants,
        status: "published",
      },
    })
    await payload.update({
      collection,
      id,
      locale: "en",
      data: { title, slug, description: "Chocolate or passion fruit marquesa." },
    })
  }

  const global = "dessert-settings"
  if ((await payload.findGlobal({ slug: global })).id) return
  const saved = await payload.updateGlobal({
    slug: global,
    locale: "fr",
    data: {
      orderingOpen: true,
      notifyEmail: "orders@example.org",
      deliveryWindows: defaults("delivery", "fr"),
      pickupWindows: defaults("pickup", "fr"),
      pickupAddress: "Adresse à confirmer",
    },
  })
  await payload.updateGlobal({
    slug: global,
    locale: "en",
    data: {
      pickupAddress: "Address to be confirmed",
      deliveryWindows: saved.deliveryWindows.map((row, i) => ({ ...row, ...defaults("delivery", "en")[i] })),
      pickupWindows: saved.pickupWindows.map((row) => ({ ...row, ...defaults("pickup", "en")[0] })),
    },
  })
}

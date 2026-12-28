import type { DessertSetting } from "@/payload-types"
import type { Payload } from "payload"
import { beforeAll, describe, expect, it, onTestFinished } from "vitest"
import { getTestPayload, hasTestDb, uid } from "../../../../test/integration"
import { getDesserts, getDessertSettings, seedDesserts } from "../index"
import { defaults } from "../collections/settings"

const slug = "dessert-settings"
const collection = "desserts"
const flavours = "dessert-flavours"

function invalid(save: Promise<unknown>, path: string) {
  return expect(save).rejects.toMatchObject({
    data: { errors: expect.arrayContaining([expect.objectContaining({ path })]) },
  })
}

describe.skipIf(!hasTestDb)("desserts with Postgres", { timeout: 30_000 }, () => {
  let payload: Payload
  beforeAll(async () => {
    payload = await getTestPayload()
  }, 60000)

  // Snapshot parent first so restoration preserves missing globals, row IDs and both locales.
  async function preserveSettings() {
    const { drizzle, tables } = payload.db
    const snapshot = await Promise.all(
      [
        "",
        "_locales",
        "_texts",
        "_delivery_days",
        "_pickup_days",
        "_delivery_windows",
        "_pickup_windows",
        "_delivery_windows_locales",
        "_pickup_windows_locales",
      ].map(async (suffix) => {
        const table = tables["dessert_settings" + suffix]!
        return { table, rows: await drizzle.select().from(table) }
      }),
    )
    onTestFinished(async () => {
      await drizzle.transaction(async (tx) => {
        await tx.delete(tables.dessert_settings!)
        for (const { table, rows } of snapshot) {
          if (rows.length) await tx.insert(table).values(rows)
        }
      })
    })
  }

  async function flavour(active = true) {
    const { id } = await payload.create({ collection: flavours, data: { name: uid(), active } })
    onTestFinished(async () => {
      await payload.delete({ collection: flavours, id })
    })
    return id
  }

  async function dessert(
    variants: { flavour: number; price: number; priceDollars?: string; active?: boolean }[],
  ) {
    const doc = await payload.create({
      collection,
      locale: "fr",
      depth: 0,
      data: { title: "Gâteau", slug: uid(), description: "Au citron", variants, status: "draft" },
    })
    onTestFinished(async () => {
      await payload.delete({ collection, id: doc.id })
    })
    return doc
  }

  it("round-trips dollar edits and identifies the invalid variant", async () => {
    const id = await flavour()
    const doc = await dessert([{ flavour: id, price: 0, priceDollars: "35,50" }])
    const opts = { collection, id: doc.id, depth: 0 } as const
    const read = async () => (await payload.findByID(opts)).variants[0]!
    const row = await read()
    expect(row).toMatchObject({ price: 3550, priceDollars: "35.5" })
    await payload.update({ ...opts, data: { variants: [{ ...row, priceDollars: "42.25" }] } })
    const edited = await read()
    expect(edited).toMatchObject({ price: 4225, priceDollars: "42.25" })
    await payload.update({ ...opts, data: { variants: [edited] } })
    expect(await read()).toEqual(edited)
    await invalid(
      payload.update({
        ...opts,
        data: { variants: [edited, { flavour: id, price: 0, priceDollars: "-1" }] },
      }),
      "variants.1.priceDollars",
    )
  })

  it("keeps valid open settings intact after rejected edits", async () => {
    await preserveSettings()
    const deliveryWindows = defaults("delivery", "fr")
    const pickupWindows = defaults("pickup", "fr")
    await payload.updateGlobal({
      slug,
      data: {
        orderingOpen: true,
        notifyEmail: "orders@example.org",
        deliveryWindows,
        pickupWindows,
        deliveryDays: ["4"],
        pickupDays: ["5"],
        horizonDays: 365,
        noticeHours: 8760,
        refundNoticeHours: 8760,
        ordersPerWindow: 1000,
      },
    })
    const read = () => payload.findGlobal({ slug })
    const saved = await read()
    expect(saved).toMatchObject({ orderingOpen: true, deliveryWindows, pickupWindows })
    for (const [path, data] of [
      [
        "deliveryWindows.1.start",
        { deliveryWindows: [deliveryWindows[0]!, { ...deliveryWindows[1]!, start: "11:00" }] },
      ],
      ["pickupWindows.0.end", { pickupWindows: [{ ...pickupWindows[0]!, end: "08:00" }] }],
      ["deliveryFeeDollars", { deliveryFeeDollars: "-1" }],
      ["pickupDays", { pickupDays: [] }],
      ["deliveryDays", { deliveryDays: [] }],
      ["horizonDays", { horizonDays: 366 }],
      ["noticeHours", { noticeHours: 8761 }],
      ["refundNoticeHours", { refundNoticeHours: 8761 }],
      ["ordersPerWindow", { ordersPerWindow: 1001 }],
    ] satisfies [string, Partial<DessertSetting>][]) {
      await invalid(payload.updateGlobal({ slug, data }), path)
      expect(await read()).toEqual(saved)
    }
  })

  it("publishes localized text and only active choices", async () => {
    const active = await flavour()
    const inactive = await flavour(false)
    await payload.update({ collection: flavours, id: active, locale: "fr", data: { name: "Citron" } })
    await payload.update({ collection: flavours, id: active, locale: "en", data: { name: "Lemon" } })
    const doc = await dessert([
      { flavour: active, price: 100, active: true },
      { flavour: active, price: 200, active: false },
      { flavour: inactive, price: 300, active: true },
    ])
    expect(await getDesserts("fr", doc.slug)).toEqual([])
    const english = uid()
    await payload.update({
      collection,
      id: doc.id,
      locale: "en",
      data: { title: "Cake", description: "With lemon", slug: english, status: "published" },
    })
    for (const [locale, key, title, description, name] of [
      ["fr", doc.slug, "Gâteau", "Au citron", "Citron"],
      ["en", english, "Cake", "With lemon", "Lemon"],
    ] as const) {
      expect(await getDesserts(locale, key)).toMatchObject([
        { title, description, variants: [{ price: 100, flavour: { name } }] },
      ])
    }
  })

  it("shows the default amounts in dollars before the first save, and keeps them when saved", async () => {
    await preserveSettings()
    const { drizzle, tables } = payload.db
    await drizzle.delete(tables.dessert_settings!)
    const opened = await payload.findGlobal({ slug })
    expect(opened).toMatchObject({ deliveryFee: 1000, deliveryFeeDollars: "10", minimumOrderDollars: "0" })
    // An amount sent in cents must win over the default.
    await payload.updateGlobal({ slug, data: { deliveryFee: 550 } })
    expect(await payload.findGlobal({ slug })).toMatchObject({ deliveryFee: 550, deliveryFeeDollars: "5.5" })
  })

  it("refuses anonymous reads", async () => {
    for (const collection of [flavours, "desserts"] as const) {
      await expect(payload.find({ collection, overrideAccess: false })).rejects.toMatchObject({ status: 403 })
    }
    await expect(payload.findGlobal({ slug, overrideAccess: false })).rejects.toMatchObject({ status: 403 })
  })

  it("protects flavours even on drafts and allows deleting unused ones", async () => {
    const id = await flavour()
    await dessert([{ flavour: id, price: 100 }])
    await expect(payload.delete({ collection: flavours, id })).rejects.toMatchObject({
      status: 409,
      message: expect.stringMatching(/Désactivez-la.*Turn it off.*Desactívalo/),
    })
    const unused = await payload.create({ collection: flavours, data: { name: uid() } })
    await expect(payload.delete({ collection: flavours, id: unused.id })).resolves.toMatchObject({
      id: unused.id,
    })
  })

  it("seeds once and respects changed settings when closed", async () => {
    const seeded = async () => {
      const [desserts, choices] = await Promise.all([
        payload.find({
          collection,
          locale: "fr",
          depth: 0,
          where: { slug: { equals: "marquesa" } },
        }),
        payload.find({
          collection: flavours,
          locale: "fr",
          where: { name: { in: ["Chocolat", "Fruit de la passion"] } },
        }),
      ])
      return { desserts: desserts.docs.map((d) => d.id), choices: choices.docs.map((d) => d.id).sort() }
    }
    const [initial, before] = await Promise.all([payload.findGlobal({ slug }), seeded()])
    if (!initial.id) expect(initial.orderingOpen).toBe(false)
    onTestFinished(async () => {
      const after = await seeded()
      for (const id of after.desserts)
        if (!before.desserts.includes(id)) await payload.delete({ collection, id })
      for (const id of after.choices)
        if (!before.choices.includes(id)) await payload.delete({ collection: flavours, id })
    })
    // Vitest runs cleanup in reverse registration order. Restore settings first.
    await preserveSettings()
    await seedDesserts(payload)
    const [first, opened] = await Promise.all([
      seeded(),
      initial.id ? undefined : payload.findGlobal({ slug }),
    ])
    expect(first.desserts).toHaveLength(1)
    expect(first.choices).toHaveLength(2)
    if (!initial.id) expect(opened?.orderingOpen).toBe(true)
    await payload.updateGlobal({ slug, data: { orderingOpen: false, horizonDays: 9 } })
    const changed = await payload.findGlobal({ slug })
    await seedDesserts(payload)
    const [second, settings, publicSettings] = await Promise.all([
      seeded(),
      payload.findGlobal({ slug }),
      getDessertSettings("fr", {}),
    ])
    expect(second).toEqual(first)
    expect(settings).toEqual(changed)
    expect(publicSettings).toEqual({
      orderingOpen: false,
      earliest: { pickup: null, delivery: null },
    })
  })
})

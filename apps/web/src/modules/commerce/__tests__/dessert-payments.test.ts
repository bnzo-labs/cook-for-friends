import type { DessertOrder } from "@/payload-types"
import type { Payload } from "payload"
import type Stripe from "stripe"
import { beforeAll, describe, it, expect, vi, onTestFinished } from "vitest"
import { makeStaff } from "../../../../test/fixtures"
import { getTestPayload, hasTestDb, uid } from "../../../../test/integration"
import { availableDates, dessertCheckout, getBookedCounts } from "@/modules/desserts"
import { processStripeEvent } from "../webhook/envelope"

const stripe = vi.hoisted(() => ({
  create: vi.fn(async () => ({ id: "cs_" + uid(), url: "https://example.org/pay" })),
  expire: vi.fn(async () => undefined),
  refund: vi.fn(async () => ({ id: "re_" + uid(), amount: 750, created: 1800000000, status: "succeeded" })),
}))
vi.mock("@/lib/stripe", async (original) => ({
  ...(await original<typeof import("@/lib/stripe")>()),
  getStripeClient: () => ({
    checkout: { sessions: { create: stripe.create, expire: stripe.expire } },
    refunds: { create: stripe.refund },
  }),
}))

describe.skipIf(!hasTestDb)("dessert checkout and Stripe with Postgres", { timeout: 120000 }, () => {
  let payload: Payload
  beforeAll(async () => {
    payload = await getTestPayload()
  }, 60000)
  const collection = "dessert-orders"
  const slug = "dessert-settings"
  async function setup() {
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
        for (const { table, rows } of snapshot) if (rows.length) await tx.insert(table).values(rows)
      })
    })
    vi.clearAllMocks()
    const flavour = await payload.create({ collection: "dessert-flavours", data: { name: uid(), active: true } })
    onTestFinished(async () => {
      await payload.delete({ collection: "dessert-flavours", id: flavour.id })
    })
    const dessert = await payload.create({
      collection: "desserts",
      data: {
        title: "Pie",
        slug: uid(),
        description: "Pie",
        variants: [{ flavour: flavour.id, price: 750, active: true }],
        status: "published",
      },
    })
    onTestFinished(async () => {
      await payload.delete({ collection: "desserts", id: dessert.id })
    })
    const email = uid() + "@example.org"
    const where = { email: { equals: email } }
    onTestFinished(async () => {
      await payload.delete({ collection, where })
    })
    const windowKey = uid()
    const settings = await payload.updateGlobal({
      slug,
      data: {
        orderingOpen: true,
        notifyEmail: "orders@example.org",
        ordersPerWindow: 1,
        noticeHours: 1,
        horizonDays: 14,
        minimumOrder: 0,
        closedDates: [],
        pickupDays: ["4", "5"],
        deliveryDays: ["4"],
        pickupWindows: [{ key: windowKey, label: "Pickup", start: "09:00", end: "12:00" }],
        deliveryWindows: [{ key: windowKey, label: "Delivery", start: "09:00", end: "12:00" }],
      },
    })
    const date = availableDates(settings, {}, new Date()).pickup[0]!.date
    const cart = {
      method: "pickup",
      date,
      windowKey,
      name: "Test",
      email,
      phone: "1234567",
      locale: "fr",
      lines: [{ dessertId: dessert.id, variantId: dessert.variants[0]!.id, quantity: 1 }],
    }
    const checkout = (token = uid()) => dessertCheckout(cart, token)
    const orders = async () => (await payload.find({ collection, where, pagination: false })).docs
    const pending = async () => (await orders()).find((o) => o.status === "pending")!
    const booked = async () => (await getBookedCounts()).pickup?.[date]?.[windowKey] ?? 0
    return { checkout, orders, pending, booked, where }
  }

  function payment(order: DessertOrder) {
    const metadata = { kind: "dessert", cartToken: order.cartToken, orderId: String(order.id) }
    const payment_intent = "pi_" + uid()
    const session = {
      metadata,
      id: order.stripeCheckoutSessionId,
      payment_intent,
      payment_status: "paid",
      amount_total: 750,
      currency: "cad",
    }
    const event = (type: string, extra: object = {}) =>
      ({ id: "evt_" + uid(), type, data: { object: { ...session, ...extra } } }) as unknown as Stripe.Event
    return { event, payment_intent, read: () => payload.findByID({ collection, id: order.id }) }
  }

  it("serializes the last spot, concurrent payments, replays and dashboard refunds", async () => {
    const { checkout, pending, booked, where } = await setup()
    const attempts = await Promise.allSettled([checkout(), checkout()])
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1)
    expect(attempts).toContainEqual(
      expect.objectContaining({ status: "rejected", reason: expect.objectContaining({ code: "WINDOW_FULL" }) }),
    )
    expect(stripe.create).toHaveBeenCalledTimes(1)
    expect(await booked()).toBe(1)
    const order = await pending()
    expect(order.number).toMatch(/^CFF-D-\d{6,}$/)
    await expect(payload.find({ collection, where, overrideAccess: false, user: null })).rejects.toMatchObject({
      status: 403,
    })
    const { event, read } = payment(order)
    for (const extra of [{ currency: "usd" }, { amount_total: 5 }, { payment_status: "unpaid" }]) {
      await processStripeEvent(event("checkout.session.completed", extra))
      expect((await read()).status).toBe("pending")
    }
    const completed = event("checkout.session.completed")
    const outcomes = await Promise.all(
      [completed, completed, event("checkout.session.async_payment_succeeded")].map(processStripeEvent),
    )
    expect(outcomes.map((r) => r.outcome).sort()).toEqual(["applied", "skipped", "skipped"])
    await processStripeEvent(event("checkout.session.expired"))
    await processStripeEvent(
      event("invoice.finalized", { id: "in_" + uid(), invoice_pdf: "https://example.org/pdf" }),
    )
    expect(await read()).toMatchObject({ status: "paid", invoicePdfUrl: "https://example.org/pdf" })
    const staff = await makeStaff(payload, "staff")
    onTestFinished(async () => {
      await payload.delete({ collection: "users", id: staff.id })
    })
    const opts = {
      collection: "dessert-orders",
      id: order.id,
      overrideAccess: false,
      user: { ...staff, collection: "users" },
    } as const
    await expect(payload.update({ ...opts, data: { status: "completed" } })).rejects.toThrow()
    await payload.update({ ...opts, data: { status: "ready", total: 0, lines: [] } })
    expect(await read()).toMatchObject({ status: "ready", total: 750, lines: [{ unitPrice: 750 }] })
    await payload.update({ ...opts, data: { status: "completed" } })
    await expect(payload.delete(opts)).rejects.toThrow()
    const partial = { id: "re_" + uid(), amount: 200, created: 1800000000 }
    const charge = { amount: 750, amount_refunded: 200, refunds: { data: [partial] } }
    for (let i = 0; i < 2; i++) await processStripeEvent(event("charge.refunded", charge))
    expect(await read()).toMatchObject({ status: "completed", refunds: [{ amount: 200 }] })
    await processStripeEvent(
      event("charge.refunded", {
        ...charge,
        amount_refunded: 750,
        refunds: { data: [partial, { ...partial, id: "re_" + uid(), amount: 550 }] },
      }),
    )
    expect((await read()).status).toBe("refunded")
    expect((await read()).refunds).toHaveLength(2)
    expect(await booked()).toBe(0)
  })

  it("releases on Stripe failure and replacement, refunds a late payment once and accepts one with room", async () => {
    const { checkout, pending, booked } = await setup()
    stripe.create.mockRejectedValueOnce(new Error("offline"))
    await expect(checkout()).rejects.toMatchObject({ code: "SESSION_UNAVAILABLE" })
    expect(await booked()).toBe(0)
    const token = uid()
    await checkout(token)
    const first = await pending()
    const late = payment(first)
    await checkout(token)
    expect(stripe.expire).toHaveBeenCalledWith(first.stripeCheckoutSessionId)
    await Promise.all(
      ["checkout.session.completed", "checkout.session.async_payment_succeeded"].map((type) =>
        processStripeEvent(late.event(type)),
      ),
    )
    expect(stripe.refund).toHaveBeenCalledTimes(1)
    expect(stripe.refund).toHaveBeenCalledWith(
      { amount: 750, payment_intent: late.payment_intent },
      { idempotencyKey: "dessert-oversell-" + late.payment_intent },
    )
    expect((await late.read()).status).toBe("refunded")
    const next = payment(await pending())
    await processStripeEvent(next.event("checkout.session.async_payment_failed"))
    expect(await booked()).toBe(0)
    await processStripeEvent(next.event("checkout.session.async_payment_succeeded"))
    expect((await next.read()).status).toBe("paid")
  })
})

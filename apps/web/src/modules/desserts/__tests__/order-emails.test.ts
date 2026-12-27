import { sql } from "@payloadcms/db-postgres/drizzle"
import type { Payload } from "payload"
import Stripe from "stripe"
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest"
import { getTestPayload, hasTestDb, uid } from "../../../../test/integration"
import { makeStaff } from "../../../../test/fixtures"
import { withTransaction } from "@/lib/tx"
import { handleStripeEvent } from "@/modules/commerce"
import { cancelDessertOrder } from "../cancel"
import { prepareDessertEvent } from "../payment"
import { getBookedCounts } from "../reservations"

const stripe = vi.hoisted(() => ({
  create: vi.fn(async () => ({ id: "re_" + uid(), amount: 750, created: 1800000000, status: "succeeded" })),
  list: vi.fn(() => []),
}))
vi.mock("@/lib/stripe", async (original) => ({
  ...(await original<typeof import("@/lib/stripe")>()),
  getStripeClient: () => ({ refunds: stripe }),
}))
vi.mock("next/headers", () => ({ headers: () => new Headers() }))

describe.skipIf(!hasTestDb)("dessert email transactions with Postgres", { timeout: 120000 }, () => {
  let payload: Payload
  const secret = uid()
  const collection = "dessert-orders"
  const slug = "dessert-settings"
  beforeAll(async () => {
    payload = await getTestPayload()
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret)
  }, 60000)
  afterAll(() => { vi.unstubAllEnvs() })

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
    await payload.updateGlobal({ slug, data: { notifyEmail: "orders@example.org", ordersPerWindow: 1 } })
    const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
    const key = uid()
    const email = uid() + "@example.org"
    async function reserve() {
      return payload.create({
        collection,
        data: {
          number: uid(), cartToken: uid(), stripeCheckoutSessionId: "cs_" + uid(),
          status: "pending", reservedUntil: new Date(Date.now() + 1800000).toISOString(),
          name: "Buyer", email, phone: "1234567", locale: "fr",
          method: "pickup", date, window: { key, label: "Morning", start: "09:00", end: "12:00" },
          lines: [{ dessertId: 1, variantId: uid(), name: "Pie", flavour: "Apple", quantity: 1, unitPrice: 750 }],
          total: 750, taxGst: 0, taxQst: 0, deliveryFee: 0,
        },
      })
    }
    const order = await reserve()
    const id = order.id
    const payment_intent = "pi_" + uid()
    const event = (type = "checkout.session.completed", extra = {}) => ({
      id: "evt_" + uid(), type, data: { object: {
        id: order.stripeCheckoutSessionId, payment_intent, payment_status: "paid", amount_total: 750, currency: "cad",
        metadata: { kind: "dessert", orderId: String(id), cartToken: order.cartToken }, ...extra,
      } },
    }) as unknown as Stripe.Event
    async function send(e = event()) {
      const body = JSON.stringify(e)
      const signature = Stripe.webhooks.generateTestHeaderString({ payload: body, secret })
      expect(await handleStripeEvent(body, signature)).toMatchObject({ ok: true })
    }
    const filter = sql`task_slug = 'send-email' AND input->>'template' = 'dessert-order'
      AND input->'data'->>'number' = ${order.number}`
    const jobQuery = sql`
        SELECT input->'data'->>'kind' AS kind, input->>'to' AS recipient FROM payload_jobs
        WHERE ${filter} ORDER BY id`
    const jobs = async () => (await drizzle.execute(jobQuery)).rows
    onTestFinished(async () => {
      await drizzle.execute(sql`DELETE FROM payload_jobs WHERE ${filter}`)
      await payload.delete({ collection, where: { email: { equals: email } } })
    })
    const read = () => payload.findByID({ collection, id })
    const booked = async () => (await getBookedCounts()).pickup?.[date]?.[key] ?? 0
    const confirmations = [{ kind: "paid", recipient: email }, { kind: "owner", recipient: "orders@example.org" }]
    const cancelled = [...confirmations, { kind: "cancelled", recipient: email }]
    return { event, send, jobs, jobQuery, read, booked, reserve, email, confirmations, cancelled, id }
  }

  async function staffSession() {
    const staff = await makeStaff(payload, "staff")
    const auth = vi.spyOn(payload, "auth").mockResolvedValue({
      user: { ...staff, collection: "users" }, permissions: {},
    } as never)
    onTestFinished(async () => {
      auth.mockRestore()
      await payload.delete({ collection: "users", id: staff.id })
    })
  }

  it("queues exactly two confirmations across concurrent settlement and replay", async () => {
    const { send, event, jobs, confirmations } = await setup()
    const completed = event()
    await Promise.all([send(completed), send(event("checkout.session.async_payment_succeeded"))])
    expect(await jobs()).toEqual(confirmations)
    await send(completed)
    expect(await jobs()).toEqual(confirmations)
  })

  it("rolls both jobs back with settlement", async () => {
    const { event, jobs, jobQuery, confirmations, read } = await setup()
    const apply = await prepareDessertEvent(event())
    await expect(withTransaction(async scope => {
      expect(await apply(scope)).toMatchObject({ outcome: "applied" })
      expect((await scope.db.execute(jobQuery)).rows).toEqual(confirmations)
      throw new Error("abort settlement")
    })).rejects.toThrow("abort settlement")
    expect((await read()).status).toBe("pending")
    expect(await jobs()).toEqual([])
  })

  it("queues only the late refund when another reservation fills the window", async () => {
    const { send, event, reserve, jobs, email, read } = await setup()
    await send(event("checkout.session.expired"))
    await reserve()
    await send()
    expect((await read()).status).toBe("refunded")
    expect(await jobs()).toEqual([{ kind: "oversell", recipient: email }])
  })

  it("serializes staff cancellations and ignores a subsequent charge refund", async () => {
    const { send, event, jobs, read, booked, id, cancelled } = await setup()
    await staffSession()
    await send()
    expect(await booked()).toBe(1)
    expect(await Promise.all([cancelDessertOrder(id), cancelDessertOrder(id)])).toEqual(["done", "done"])
    expect(stripe.create).toHaveBeenCalledTimes(1)
    expect(await booked()).toBe(0)
    expect((await read()).status).toBe("refunded")
    expect(await jobs()).toEqual(cancelled)
    const refund = await stripe.create.mock.results[0]!.value
    await send(event("charge.refunded", { amount: 750, amount_refunded: 750, refunds: { data: [refund] } }))
    expect((await read()).refunds).toHaveLength(1)
    expect(await jobs()).toEqual(cancelled)
  })

  it("releases capacity on Stripe failure and sends the refund notice on retry", async () => {
    const { send, jobs, read, booked, id, confirmations, cancelled } = await setup()
    await staffSession()
    await send()
    stripe.create.mockRejectedValueOnce(new Error("offline"))
    expect(await cancelDessertOrder(id)).toBe("retry")
    expect((await read()).status).toBe("cancelled")
    expect(await booked()).toBe(0)
    expect(await jobs()).toEqual(confirmations)
    expect(await cancelDessertOrder(id)).toBe("done")
    expect((await read()).status).toBe("refunded")
    expect(await jobs()).toEqual(cancelled)
  })

  async function completedOrder() {
    const ctx = await setup()
    await staffSession()
    await ctx.send()
    await payload.update({ collection, id: ctx.id, data: { status: "completed" } })
    stripe.create.mockClear()
    return ctx
  }

  it("keeps a completed order when Stripe fails, then refunds it without passing through cancelled", async () => {
    const { jobs, read, id, confirmations, email } = await completedOrder()
    stripe.create.mockRejectedValueOnce(new Error("offline"))
    expect(await cancelDessertOrder(id)).toBe("retry")
    expect((await read()).status).toBe("completed")
    expect(await jobs()).toEqual(confirmations)
    expect(await cancelDessertOrder(id)).toBe("done")
    expect((await read()).status).toBe("refunded")
    expect((await read()).refunds).toHaveLength(1)
    expect(await jobs()).toEqual([...confirmations, { kind: "refunded", recipient: email }])
  })

  it("refunds only the balance after an earlier partial refund", async () => {
    const { send, event, read, id } = await completedOrder()
    const earlier = { id: "re_" + uid(), amount: 250, created: 1800000000, status: "succeeded" }
    await send(event("charge.refunded", { amount: 750, amount_refunded: 250, refunds: { data: [earlier] } }))
    expect((await read()).status).toBe("completed")
    stripe.list.mockReturnValueOnce([earlier] as never)
    stripe.create.mockResolvedValueOnce({ id: "re_" + uid(), amount: 500, created: 1800000000, status: "succeeded" })
    expect(await cancelDessertOrder(id)).toBe("done")
    expect(stripe.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 500 }), expect.anything())
    expect((await read()).refunds).toHaveLength(2)
  })

  it("gives one refund and one email for double clicks racing the charge refund event", async () => {
    const { send, event, jobs, read, id, confirmations, email } = await completedOrder()
    const refund = { id: "re_" + uid(), amount: 750, created: 1800000000, status: "succeeded" }
    stripe.create.mockResolvedValue(refund)
    await Promise.all([
      cancelDessertOrder(id),
      cancelDessertOrder(id),
      send(event("charge.refunded", { amount: 750, amount_refunded: 750, refunds: { data: [refund] } })),
    ])
    expect(stripe.create.mock.calls.length).toBeLessThanOrEqual(1)
    const saved = await read()
    expect(saved.status).toBe("refunded")
    expect(saved.refunds).toHaveLength(1)
    expect(await jobs()).toEqual([...confirmations, { kind: "refunded", recipient: email }])
  })
})

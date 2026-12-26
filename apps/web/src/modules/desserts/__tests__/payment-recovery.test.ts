import type Stripe from "stripe"
import { beforeAll, describe, expect, it, onTestFinished } from "vitest"
import { getTestPayload, hasTestDb, uid } from "../../../../test/integration"
import { withTransaction } from "@/lib/tx"
import { prepareDessertEvent } from "../payment"

describe.skipIf(!hasTestDb)("dessert settlement recovery", { timeout: 60000 }, () => {
  beforeAll(async () => { await getTestPayload() }, 60000)

  async function setup(recordSession = true) {
    const payload = await getTestPayload()
    const collection = "dessert-orders"
    const cartToken = uid()
    const sessionId = "cs_" + uid()
    const intent = "pi_" + uid()
    const { id } = await payload.create({
      collection,
      data: {
        number: uid(), cartToken, status: "pending", reservedUntil: new Date(Date.now() + 600000).toISOString(),
        name: "Test", phone: "1234567", email: uid() + "@example.org", locale: "en",
        method: "pickup", date: "2030-01-01", window: { key: uid(), label: "Pickup", start: "10:00", end: "12:00" },
        lines: [{ dessertId: 1, variantId: uid(), name: "Pie", flavour: "Apple", quantity: 1, unitPrice: 1000 }],
        deliveryFee: 0, taxGst: 0, taxQst: 0, total: 1000,
        stripeCheckoutSessionId: recordSession ? sessionId : null,
      },
    })
    onTestFinished(async () => { await payload.delete({ collection, id }) })
    const send = async (type: string, fields: object) => {
      const object = {
        id: sessionId, metadata: { kind: "dessert", cartToken, orderId: String(id) },
        payment_intent: intent, payment_status: "unpaid", currency: "cad", ...fields,
      }
      const event = { id: "evt_" + uid(), type, data: { object } } as unknown as Stripe.Event
      return withTransaction(await prepareDessertEvent(event))
    }
    return { send, intent, read: () => payload.findByID({ collection, id }) }
  }

  it("matches a dashboard refund after an amount mismatch", async () => {
    const { send, read, intent } = await setup()
    await send("checkout.session.completed", { payment_status: "paid", amount_total: 900 })
    expect(await read()).toMatchObject({ status: "pending", stripePaymentIntentId: intent })
    const refund = { id: "re_" + uid(), created: 1800000000, amount: 900, status: "succeeded" }
    await send("charge.refunded", { amount: 900, refunded: true, refunds: { data: [refund] } })
    expect(await read()).toMatchObject({ status: "refunded", refunds: [{ stripeRefundId: refund.id }] })
  })

  it.each(["checkout.session.expired", "checkout.session.async_payment_failed"])(
    "releases an unrecorded session and ignores a conflicting one for %s", async (type) => {
      const missing = await setup(false)
      await missing.send(type, {})
      expect((await missing.read()).status).toBe("expired")
      const recorded = await setup()
      expect(await recorded.send(type, { id: "cs_other" })).toMatchObject({ outcome: "skipped" })
      expect((await recorded.read()).status).toBe("pending")
    },
  )

  it("stores both taxes on delayed settlement", async () => {
    const { send, read } = await setup()
    await send("checkout.session.async_payment_succeeded", {
      payment_status: "paid", amount_total: 1150,
      total_details: { amount_tax: 150, breakdown: { taxes: [{ amount: 100, rate: { tax_type: "qst" } }] } },
    })
    expect(await read()).toMatchObject({ status: "paid", total: 1150, taxGst: 50, taxQst: 100 })
  })
})

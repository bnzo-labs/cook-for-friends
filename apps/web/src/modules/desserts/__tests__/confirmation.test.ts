import type { Payload } from "payload"
import { beforeAll, describe, expect, it, onTestFinished } from "vitest"
import { getTestPayload, hasTestDb, uid } from "../../../../test/integration"
import { getBookedCountsFor } from "../own-reservation"
import { getDessertConfirmation } from "../confirmation"
import { cartDigest } from "../own-reservation"
import { getBookedCounts } from "../reservations"

const collection = "dessert-orders"

describe.skipIf(!hasTestDb)("dessert confirmation and own reservation with Postgres", { timeout: 60_000 }, () => {
  let payload: Payload
  beforeAll(async () => {
    payload = await getTestPayload()
  }, 60_000)

  async function order(over: Record<string, unknown> = {}) {
    const token = uid() + uid()
    const doc = await payload.create({
      collection,
      data: {
        number: uid(),
        cartToken: cartDigest(token),
        stripeCheckoutSessionId: "cs_test_" + uid(),
        status: "pending",
        reservedUntil: new Date(Date.now() + 1800000).toISOString(),
        name: "Buyer",
        email: "buyer@example.org",
        phone: "1234567",
        locale: "en",
        method: "pickup",
        date: "2099-01-04",
        window: { key: "w" + uid(), label: "Morning", start: "09:00", end: "12:00" },
        pickupAddress: "1 Test Street",
        lines: [{ dessertId: 1, variantId: uid(), name: "Pie", flavour: "Apple", quantity: 2, unitPrice: 750 }],
        total: 1500,
        taxGst: 75,
        taxQst: 150,
        deliveryFee: 0,
        ...over,
      } as never,
    })
    onTestFinished(async () => {
      await payload.delete({ collection, id: doc.id })
    })
    return { doc, token }
  }

  it("shows the order only when the session id matches and the cart cookie matches its digest", async () => {
    const { doc, token } = await order({ status: "paid" })
    const session = doc.stripeCheckoutSessionId!
    const shown = await getDessertConfirmation(session, token, "en")
    expect(shown).toMatchObject({ status: "paid", number: doc.number, subtotal: 1500, tax: 225, total: 1500 })
    expect(shown?.lines).toHaveLength(1)
    // Same session id, another browser, no cookie, an unknown session, junk: nothing personal.
    expect(await getDessertConfirmation(session, uid() + uid(), "en")).toBeNull()
    expect(await getDessertConfirmation(session, null, "en")).toBeNull()
    expect(await getDessertConfirmation("cs_test_" + uid(), token, "en")).toBeNull()
    expect(await getDessertConfirmation("not a session", token, "en")).toBeNull()
    expect(await getDessertConfirmation(null, token, "en")).toBeNull()
  })

  it("reports pending (no tax yet) and refunded orders, never cancelled or expired ones", async () => {
    const pending = await order()
    expect(await getDessertConfirmation(pending.doc.stripeCheckoutSessionId, pending.token, "en")).toMatchObject({
      status: "pending",
      tax: 0,
    })
    const refunded = await order({ status: "refunded" })
    expect(await getDessertConfirmation(refunded.doc.stripeCheckoutSessionId, refunded.token, "en")).toMatchObject({
      status: "refunded",
    })
    for (const status of ["cancelled", "expired"]) {
      const gone = await order({ status })
      expect(await getDessertConfirmation(gone.doc.stripeCheckoutSessionId, gone.token, "en")).toBeNull()
    }
    const done = await order({ status: "completed" })
    expect(await getDessertConfirmation(done.doc.stripeCheckoutSessionId, done.token, "en")).toMatchObject({
      status: "paid",
    })
  })

  it("leaves the customer's own pending reservation out of the counts, and nobody else's", async () => {
    const { doc, token } = await order()
    const slot = { method: doc.method, date: doc.date, key: doc.window.key }
    const count = (b: Awaited<ReturnType<typeof getBookedCounts>>) => b[slot.method]?.[slot.date]?.[slot.key] ?? 0
    expect(count(await getBookedCounts())).toBe(1)
    expect(count(await getBookedCountsFor(token))).toBe(0)
    expect(count(await getBookedCountsFor(uid() + uid()))).toBe(1)
    expect(count(await getBookedCountsFor(null))).toBe(1)
  })

  it("still counts the customer's own paid order", async () => {
    const { doc, token } = await order({ status: "paid" })
    const mine = await getBookedCountsFor(token)
    expect(mine[doc.method]?.[doc.date]?.[doc.window.key]).toBe(1)
  })
})

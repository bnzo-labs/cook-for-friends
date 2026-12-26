import type Stripe from "stripe"
import { expect, it, vi } from "vitest"
import type { TxScope } from "@/lib/tx"
import { enqueueEmail } from "@/modules/notifications"
import { prepareDessertEvent } from "./payment"

vi.mock("@/modules/notifications", () => ({ enqueueEmail: vi.fn() }))

it.each([true, false])("queues one pair on settlement with showHours=%s", async showHours => {
  vi.clearAllMocks()
  const order = {
    id: 1, number: "D1", cartToken: "cart", status: "pending", reservedUntil: "2099-01-01",
    stripeCheckoutSessionId: "cs_test", total: 500, locale: "fr", email: "buyer@example.org",
    method: "delivery", address: "Street", postalCode: "H1A", deliveryFee: 100, date: "2030-01-01",
    window: { label: "Matin", key: "am", start: "09:00", end: "11:00" },
    lines: [{ name: "Pie", flavour: "Apple", quantity: 1, unitPrice: 400 }],
  }
  const payload = {
    findByID: async () => order,
    findGlobal: async () => ({ notifyEmail: "owner@example.org", showHours }),
    update: async ({ data }: { data: object }) => Object.assign(order, data),
  }
  const req = { payload, transactionID: 1 }
  const scope = { tx: { req }, db: { execute: vi.fn() } } as unknown as TxScope
  const object = {
    id: "cs_test", metadata: { orderId: "1", cartToken: "cart" }, currency: "cad",
    payment_status: "paid", payment_intent: "pi_test", amount_total: 575,
    total_details: { amount_tax: 75, breakdown: { taxes: [{ amount: 50, rate: { tax_type: "qst" } }] } },
  }
  for (const type of ["checkout.session.completed", "checkout.session.async_payment_succeeded"]) {
    const apply = await prepareDessertEvent({ type, data: { object } } as unknown as Stripe.Event)
    await apply(scope)
  }
  expect(enqueueEmail).toHaveBeenCalledTimes(2)
  const jobs = vi.mocked(enqueueEmail).mock.calls.map(([job]) => job)
  expect(jobs).toMatchObject([
    { to: order.email, data: { kind: "paid" } },
    { to: "owner@example.org", data: { kind: "owner" } },
  ])
  for (const job of jobs) {
    expect(job.tx?.req).toBe(req)
    expect(job.data).toMatchObject({
      number: "D1", taxGst: 25, taxQst: 50, total: 575, address: "Street, H1A",
      window: showHours ? "Matin (09:00–11:00)" : "Matin",
    })
  }
})

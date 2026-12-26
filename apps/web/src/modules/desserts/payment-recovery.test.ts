import type Stripe from "stripe"
import { expect, it, vi } from "vitest"
import { errorIdentifiers } from "@/lib/log-error"
import { readTaxes } from "@/lib/stripe-taxes"
import { refundOversell } from "./payment"

const stripe = vi.hoisted(() => ({
  refunds: { create: vi.fn(), list: vi.fn() },
  checkout: { sessions: { retrieve: vi.fn() } },
}))
vi.mock("@/lib/stripe", () => ({ getStripeClient: () => stripe }))

it("recovers the existing refund after the Stripe idempotency key has expired", async () => {
  stripe.refunds.create.mockRejectedValueOnce({ code: "charge_already_refunded" })
  const existing = { id: "re_existing", status: "succeeded", amount: 500 }
  stripe.refunds.list.mockResolvedValueOnce({ data: [{ status: "failed" }, existing] })
  expect(await refundOversell("pi_retry", 500)).toEqual(existing)
  expect(stripe.refunds.list).toHaveBeenCalledWith({ payment_intent: "pi_retry", limit: 100 })
  expect(stripe.refunds.create).toHaveBeenCalledTimes(1)
})

it("propagates refund failures without a usable refund", async () => {
  const error = { code: "charge_already_refunded" }
  stripe.refunds.create.mockRejectedValueOnce(error)
  stripe.refunds.list.mockResolvedValueOnce({ data: [{ status: "canceled" }] })
  await expect(refundOversell("pi_retry", 500)).rejects.toBe(error)
})

it("expands tax details and assigns unsplit amounts to GST", async () => {
  const session = { id: "cs_tax", total_details: { amount_tax: 150 } } as Stripe.Checkout.Session
  const client = () => stripe as unknown as Stripe
  const taxes = [{ amount: 100, rate: { display_name: "TVQ" } }]
  const retrieve = stripe.checkout.sessions.retrieve
  retrieve.mockResolvedValueOnce({ total_details: { breakdown: { taxes } } }).mockResolvedValueOnce(session)
  expect(await readTaxes(session, client)).toEqual({ gst: 50, qst: 100, total: 150 })
  expect(retrieve).toHaveBeenCalledWith("cs_tax", { expand: ["total_details.breakdown"] })
  expect(await readTaxes(session, client)).toEqual({ gst: 150, qst: 0, total: 150 })
})

it("keeps only error identifiers even for ordinary errors", () => {
  const fields = { name: "Error", type: "StripeInvalidRequestError", code: "invalid_tax_code" }
  expect(errorIdentifiers({ ...fields, message: "private", raw: "private" })).toEqual(fields)
  expect(JSON.stringify(errorIdentifiers(new Error("private")))).toBe('{"name":"Error"}')
})

import { expect, it } from "vitest"
import { paymentAmounts } from "./payment"

const paid = {
  currency: "cad",
  amount_subtotal: 1000,
  amount_total: 1150,
  total_details: { amount_tax: 150, amount_shipping: 0, amount_discount: 0 },
}

it("verifies the sold amount before adding Stripe tax", () => {
  expect(paymentAmounts(1000, paid)).toEqual({ total: 1150, tax: 150 })
  expect(paymentAmounts(1000, { ...paid, total_details: null, amount_total: 1000 })).toEqual({
    total: 1000,
    tax: 0,
  })
})

it.each([{ currency: "usd" }, { amount_total: 999 }, { amount_subtotal: 850 }])(
  "rejects inconsistent settlement %o",
  (change) => {
    expect(paymentAmounts(1000, { ...paid, ...change })).toBeNull()
  },
)

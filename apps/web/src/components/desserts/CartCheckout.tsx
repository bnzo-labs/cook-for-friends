"use client"

import type { Locale } from "@/i18n/locales"
import type { ValidLine } from "./cart"

export interface CartCheckoutProps {
  locale: Locale
  /** Lines that can be sold now, with prices from the server. */
  lines: readonly ValidLine[]
  /** Integer CAD cents. */
  subtotal: number
  /** True when ordering is open, the cart has lines and none of them is unavailable. */
  canContinue: boolean
}

/**
 * The one place where the checkout (date, contact details, payment) plugs into the cart.
 * `cff-w5-15-dessert-checkout-pages` renders its form here when `canContinue` is true.
 * Until then nothing is shown, so the cart has no payment button.
 */
export function CartCheckout({ lines, canContinue }: CartCheckoutProps) {
  return <div data-cart-checkout data-can-continue={canContinue} data-line-count={lines.length} />
}

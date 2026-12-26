"use client"

import { useEffect } from "react"
import { RETURN_FLAG } from "./checkout-form"
import { writeCart } from "./cart-store"

/**
 * Runs once the confirmation page shows an order of this browser.
 * The "left for Stripe" flag is dropped (the customer came back by the success address, not a
 * cancel), and the dessert cart is emptied only when the order is paid.
 */
export function ConfirmationEffects({ paid }: { paid: boolean }) {
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(RETURN_FLAG)
    } catch {
      // Storage refused: nothing to drop.
    }
    if (paid) writeCart([])
  }, [paid])
  return null
}

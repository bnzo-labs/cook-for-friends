"use client"

import { useEffect } from "react"
import { RETURN_FLAG, isFreshFlag } from "./checkout-form"
import { writeCart } from "./cart-store"

/**
 * Runs when the confirmation page shows an order of this browser. The browser flag set just
 * before leaving for the payment page says this visit is the one that checkout returns to.
 * - paid: empty the dessert cart once and drop the flag. Opening the page again later (the flag is
 *   gone) leaves a newer cart alone.
 * - pending: keep the flag, so the cart is still emptied when the page updates to paid.
 * - refunded: drop the flag, leave the cart (nothing was ordered).
 * Without a fresh flag nothing happens.
 */
export function ConfirmationEffects({ status }: { status: "paid" | "pending" | "refunded" }) {
  useEffect(() => {
    if (status === "pending") return
    try {
      const fresh = isFreshFlag(window.sessionStorage.getItem(RETURN_FLAG), Date.now())
      window.sessionStorage.removeItem(RETURN_FLAG)
      if (fresh && status === "paid") writeCart([])
    } catch {
      // Storage refused: no flag, so nothing to do.
    }
  }, [status])
  return null
}

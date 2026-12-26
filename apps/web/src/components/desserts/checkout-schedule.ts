import type { PublicDessertSettings } from "@/modules/desserts"
import type { CheckoutSchedule } from "./checkout-form"

/** What the checkout form needs from the public settings. Null while ordering is closed. */
export function toCheckoutSchedule(settings: PublicDessertSettings): CheckoutSchedule | null {
  if (!settings.orderingOpen) return null
  const { pickupAddress, deliveryFee, minimumOrder, refundNoticeHours, pickup, delivery } = settings
  return { pickupAddress, deliveryFee, minimumOrder, refundNoticeHours, pickup, delivery }
}

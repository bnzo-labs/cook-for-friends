import { headers } from "next/headers"
import { getTranslations } from "next-intl/server"
import { getSiteSettings } from "@/modules/catalog"
import { getCurrentCustomer } from "@/modules/identity"
import type { Locale } from "@/modules/_shared"

/** What the booking sheet needs besides the rows. Read per request. */
export interface SheetContext {
  maxSeatsPerPurchase: number
  holdMinutes: number
  taxNote: string
  /** Signed-in customer's address, to prefill the waitlist form. Empty for visitors. */
  defaultEmail: string
  contactEmail: string
}

export async function loadSheetContext(locale: Locale): Promise<SheetContext> {
  const [settings, t, tl, customer] = await Promise.all([
    getSiteSettings(),
    getTranslations({ locale, namespace: "storefront.booking" }),
    getTranslations({ locale, namespace: "layout" }),
    getCurrentCustomer(await headers()).catch(() => null),
  ])
  return {
    maxSeatsPerPurchase: settings.maxSeatsPerPurchase,
    holdMinutes: settings.holdMinutes,
    taxNote: settings.chargeTaxes ? t("taxes_on") : "",
    defaultEmail: customer?.email ?? "",
    // The same address the footer shows.
    contactEmail: tl("footer.email"),
  }
}

import { placeLine, type ClassPlace } from "@/components/storefront/classes/class-rows"

/** The public class place plus the postal code, which the account shows in full. */
export type AccountPlace = ClassPlace & { postalCode?: string | null }

/** Name, street, city, postal code: whatever exists, in that order. */
export function accountPlaceLine(place: AccountPlace): string {
  const rest = place.postalCode?.trim()
  const base = placeLine(place)
  return rest ? (base ? `${base}, ${rest}` : rest) : base
}

import type { PublicDessert } from "@/modules/desserts"
import { lineKey, type CatalogueItem } from "./cart"

/** Flattens the sellable desserts into one item per variant, with prices from the server. */
export function toCatalogue(desserts: readonly PublicDessert[]): CatalogueItem[] {
  return desserts.flatMap((dessert) =>
    dessert.variants.flatMap((variant) =>
      variant.id
        ? [
            {
              dessertId: dessert.id,
              variantId: variant.id,
              slug: dessert.slug,
              title: dessert.title,
              flavour: variant.flavour.name,
              size: variant.size ?? null,
              price: variant.price,
              imageUrl: dessert.images[0]?.url ?? null,
              imageAlt: dessert.images[0]?.alt ?? null,
            },
          ]
        : [],
    ),
  )
}

export const catalogueMap = (items: readonly CatalogueItem[]) =>
  new Map(items.map((item) => [lineKey(item.dessertId, item.variantId), item] as const))

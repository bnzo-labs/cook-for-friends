/**
 * Dessert cart logic. Pure functions, no browser access, so they are easy to test.
 * The browser keeps only ids, quantity and the last known name. Prices come from the server.
 */

/** Same limits as the checkout route (`src/modules/desserts/checkout.ts`). */
export const MAX_LINES = 30
export const MAX_QUANTITY = 99

export interface CartLine {
  dessertId: number
  variantId: string
  quantity: number
  /** Last known display name, only used to name a line that is no longer for sale. */
  name: string
}

export type Cart = readonly CartLine[]

/** One sellable variant as the server describes it, in the current language. */
export interface CatalogueItem {
  dessertId: number
  variantId: string
  slug: string
  /** Dessert title. */
  title: string
  flavour: string
  size: string | null
  /** Integer CAD cents. */
  price: number
  imageUrl: string | null
  imageAlt: string | null
}

export type AddOutcome = "added" | "increased" | "capped" | "lines_full"

export const lineKey = (dessertId: number, variantId: string) => `${dessertId}:${variantId}`

export const itemName = (item: Pick<CatalogueItem, "title" | "flavour" | "size">) =>
  [item.title, item.flavour, item.size].filter(Boolean).join(" · ")

const MAX_NAME = 200
const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n)

/**
 * Reads what the browser stored. Anything that is not exactly the expected shape
 * (damaged, edited by hand, from an older version) gives an empty cart, never an error.
 */
export function parseStoredCart(raw: string | null): Cart {
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (typeof data !== "object" || data === null || (data as { v?: unknown }).v !== 1) return []
  const stored = (data as { lines?: unknown }).lines
  if (!Array.isArray(stored) || stored.length > MAX_LINES) return []
  const merged = new Map<string, CartLine>()
  for (const entry of stored) {
    if (typeof entry !== "object" || entry === null) return []
    const { dessertId, variantId, quantity, name } = entry as Record<string, unknown>
    if (
      !isInt(dessertId) ||
      dessertId < 1 ||
      dessertId > 2147483647 ||
      typeof variantId !== "string" ||
      variantId.length < 1 ||
      variantId.length > 128 ||
      !isInt(quantity) ||
      quantity < 1 ||
      quantity > MAX_QUANTITY ||
      typeof name !== "string"
    )
      return []
    const key = lineKey(dessertId, variantId)
    const previous = merged.get(key)
    merged.set(key, {
      dessertId,
      variantId,
      quantity: Math.min(MAX_QUANTITY, quantity + (previous?.quantity ?? 0)),
      name: name.slice(0, MAX_NAME),
    })
  }
  return [...merged.values()]
}

export function serializeCart(cart: Cart): string {
  return JSON.stringify({ v: 1, lines: cart })
}

export function cartCount(cart: Cart): number {
  return cart.reduce((sum, line) => sum + line.quantity, 0)
}

/** Adds a variant, or raises its quantity. Never exceeds 99 per variant or 30 lines. */
export function addToCart(
  cart: Cart,
  item: Pick<CartLine, "dessertId" | "variantId" | "name">,
  quantity: number,
): { cart: Cart; outcome: AddOutcome } {
  const key = lineKey(item.dessertId, item.variantId)
  const wanted = Math.max(1, Math.floor(quantity))
  const index = cart.findIndex((line) => lineKey(line.dessertId, line.variantId) === key)
  if (index === -1) {
    if (cart.length >= MAX_LINES) return { cart, outcome: "lines_full" }
    const capped = wanted > MAX_QUANTITY
    const line = { ...item, quantity: Math.min(wanted, MAX_QUANTITY) }
    return { cart: [...cart, line], outcome: capped ? "capped" : "added" }
  }
  const current = cart[index]!
  const total = current.quantity + wanted
  const next = { ...current, name: item.name, quantity: Math.min(total, MAX_QUANTITY) }
  return {
    cart: cart.map((line, i) => (i === index ? next : line)),
    outcome: total > MAX_QUANTITY ? "capped" : "increased",
  }
}

/** Sets a quantity, clamped to 1..99. Unknown lines are ignored. */
export function setQuantity(cart: Cart, key: string, quantity: number): Cart {
  const clamped = Math.min(MAX_QUANTITY, Math.max(1, Math.floor(quantity) || 1))
  return cart.map((line) => (lineKey(line.dessertId, line.variantId) === key ? { ...line, quantity: clamped } : line))
}

export function removeFromCart(cart: Cart, key: string): Cart {
  return cart.filter((line) => lineKey(line.dessertId, line.variantId) !== key)
}

/** Keeps the stored name current (after a language switch). Returns the same array when nothing changed. */
export function refreshNames(cart: Cart, catalogue: ReadonlyMap<string, CatalogueItem>): Cart {
  let changed = false
  const next = cart.map((line) => {
    const item = catalogue.get(lineKey(line.dessertId, line.variantId))
    const name = item ? itemName(item) : line.name
    if (name === line.name) return line
    changed = true
    return { ...line, name }
  })
  return changed ? next : cart
}

export interface ValidLine {
  key: string
  line: CartLine
  item: CatalogueItem
  lineTotal: number
}

export interface CartState {
  /** Lines that can be sold now, with prices from the server. */
  valid: readonly ValidLine[]
  /** Lines missing from the catalogue. They are left out of the subtotal. */
  unavailable: readonly { key: string; line: CartLine }[]
  /** Integer CAD cents, valid lines only. */
  subtotal: number
  /** True when there is something to buy, nothing is unavailable and ordering is open. */
  canContinue: boolean
}

export function resolveCart(
  cart: Cart,
  catalogue: ReadonlyMap<string, CatalogueItem>,
  orderingOpen: boolean,
): CartState {
  const valid: ValidLine[] = []
  const unavailable: { key: string; line: CartLine }[] = []
  for (const line of cart) {
    const key = lineKey(line.dessertId, line.variantId)
    const item = catalogue.get(key)
    if (item) valid.push({ key, line, item, lineTotal: item.price * line.quantity })
    else unavailable.push({ key, line })
  }
  const subtotal = valid.reduce((sum, { lineTotal }) => sum + lineTotal, 0)
  return { valid, unavailable, subtotal, canContinue: orderingOpen && valid.length > 0 && unavailable.length === 0 }
}

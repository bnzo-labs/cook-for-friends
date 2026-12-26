import { describe, expect, it } from "vitest"
import {
  MAX_LINES,
  MAX_QUANTITY,
  addToCart,
  cartCount,
  itemName,
  lineKey,
  parseStoredCart,
  refreshNames,
  removeFromCart,
  resolveCart,
  serializeCart,
  setQuantity,
  type CartLine,
  type CatalogueItem,
} from "../cart"
import { formatCalendarDate } from "../dates"

const item = (variantId: string, flavour: string, price = 3500, dessertId = 1): CatalogueItem => ({
  dessertId,
  variantId,
  slug: "marquesa",
  title: "Marquesa",
  flavour,
  size: null,
  price,
  imageUrl: null,
  imageAlt: null,
})
const choc = item("v-choc", "Chocolate")
const passion = item("v-pass", "Passion fruit")
const catalogue = new Map([choc, passion].map((i) => [lineKey(i.dessertId, i.variantId), i]))
const ref = (i: CatalogueItem) => ({ dessertId: i.dessertId, variantId: i.variantId, name: itemName(i) })

describe("addToCart", () => {
  it("keeps two flavours of one dessert as two lines", () => {
    const one = addToCart([], ref(choc), 1)
    const two = addToCart(one.cart, ref(passion), 1)
    expect(two.cart).toHaveLength(2)
    expect(two.outcome).toBe("added")
    expect(cartCount(two.cart)).toBe(2)
  })

  it("raises the quantity when the same variant is added again", () => {
    const first = addToCart([], ref(choc), 2).cart
    const again = addToCart(first, ref(choc), 3)
    expect(again.cart).toHaveLength(1)
    expect(again.cart[0]?.quantity).toBe(5)
    expect(again.outcome).toBe("increased")
  })

  it("stops at 99 per variant and says so", () => {
    const full = addToCart([], ref(choc), 98).cart
    const over = addToCart(full, ref(choc), 5)
    expect(over.cart[0]?.quantity).toBe(MAX_QUANTITY)
    expect(over.outcome).toBe("capped")
    expect(addToCart([], ref(choc), 500).cart[0]?.quantity).toBe(MAX_QUANTITY)
  })

  it("refuses a 31st line but still raises an existing one", () => {
    let cart: readonly CartLine[] = []
    for (let i = 1; i <= MAX_LINES; i++) cart = addToCart(cart, { dessertId: 1, variantId: `v${i}`, name: "x" }, 1).cart
    expect(cart).toHaveLength(MAX_LINES)
    const refused = addToCart(cart, { dessertId: 1, variantId: "new", name: "x" }, 1)
    expect(refused.outcome).toBe("lines_full")
    expect(refused.cart).toBe(cart)
    expect(addToCart(cart, { dessertId: 1, variantId: "v1", name: "x" }, 1).outcome).toBe("increased")
  })

  it("does not change the cart it was given", () => {
    const cart = addToCart([], ref(choc), 1).cart
    const snapshot = JSON.stringify(cart)
    addToCart(cart, ref(choc), 1)
    expect(JSON.stringify(cart)).toBe(snapshot)
  })
})

describe("setQuantity and removeFromCart", () => {
  const cart = addToCart(addToCart([], ref(choc), 1).cart, ref(passion), 2).cart
  const key = lineKey(1, "v-choc")

  it("changes one line and clamps to 1..99", () => {
    expect(setQuantity(cart, key, 7)[0]?.quantity).toBe(7)
    expect(setQuantity(cart, key, 0)[0]?.quantity).toBe(1)
    expect(setQuantity(cart, key, 1000)[0]?.quantity).toBe(MAX_QUANTITY)
    expect(setQuantity(cart, key, Number.NaN)[0]?.quantity).toBe(1)
    expect(setQuantity(cart, key, 7)[1]?.quantity).toBe(2)
  })

  it("removes a line", () => {
    expect(removeFromCart(cart, key).map((l) => l.variantId)).toEqual(["v-pass"])
  })
})

describe("parseStoredCart", () => {
  const good = serializeCart([{ dessertId: 1, variantId: "v-choc", quantity: 2, name: "Marquesa" }])

  it("round-trips a cart", () => {
    expect(parseStoredCart(good)).toEqual([{ dessertId: 1, variantId: "v-choc", quantity: 2, name: "Marquesa" }])
  })

  it.each([
    ["nothing stored", null],
    ["empty text", ""],
    ["not JSON", "{oops"],
    ["a number", "5"],
    ["null", "null"],
    ["an array", "[]"],
    ["an old version", JSON.stringify({ v: 0, lines: [] })],
    ["no version", JSON.stringify({ lines: [] })],
    ["lines that are not a list", JSON.stringify({ v: 1, lines: {} })],
    ["a line that is not an object", JSON.stringify({ v: 1, lines: [3] })],
    ["a null line", JSON.stringify({ v: 1, lines: [null] })],
    ["a fractional quantity", JSON.stringify({ v: 1, lines: [{ dessertId: 1, variantId: "a", quantity: 1.5, name: "x" }] })],
    ["a zero quantity", JSON.stringify({ v: 1, lines: [{ dessertId: 1, variantId: "a", quantity: 0, name: "x" }] })],
    ["a quantity over 99", JSON.stringify({ v: 1, lines: [{ dessertId: 1, variantId: "a", quantity: 100, name: "x" }] })],
    ["a text id", JSON.stringify({ v: 1, lines: [{ dessertId: "1", variantId: "a", quantity: 1, name: "x" }] })],
    ["a missing variant", JSON.stringify({ v: 1, lines: [{ dessertId: 1, quantity: 1, name: "x" }] })],
    ["a missing name", JSON.stringify({ v: 1, lines: [{ dessertId: 1, variantId: "a", quantity: 1 }] })],
    ["too many lines", JSON.stringify({ v: 1, lines: Array.from({ length: 31 }, (_, i) => ({ dessertId: 1, variantId: `v${i}`, quantity: 1, name: "x" })) })],
  ])("gives an empty cart for %s", (_label, raw) => {
    expect(parseStoredCart(raw)).toEqual([])
  })

  it("merges duplicate lines and keeps the total within 99", () => {
    const raw = JSON.stringify({
      v: 1,
      lines: [
        { dessertId: 1, variantId: "a", quantity: 60, name: "x" },
        { dessertId: 1, variantId: "a", quantity: 60, name: "x" },
      ],
    })
    expect(parseStoredCart(raw)).toEqual([{ dessertId: 1, variantId: "a", quantity: 99, name: "x" }])
  })

  it("stores nothing but ids, quantity and name", () => {
    const stored = JSON.parse(serializeCart(addToCart([], ref(choc), 1).cart))
    expect(Object.keys(stored.lines[0]).sort()).toEqual(["dessertId", "name", "quantity", "variantId"])
    expect(serializeCart(addToCart([], ref(choc), 1).cart)).not.toMatch(/price|3500/)
  })
})

describe("resolveCart", () => {
  const cart = [
    ...addToCart([], ref(choc), 2).cart,
    ...addToCart([], ref(passion), 1).cart,
  ]

  it("prices valid lines from the server catalogue and sums them", () => {
    const state = resolveCart(cart, catalogue, true)
    expect(state.valid.map((l) => l.lineTotal)).toEqual([7000, 3500])
    expect(state.subtotal).toBe(10500)
    expect(state.canContinue).toBe(true)
  })

  it("leaves an unavailable line out of the subtotal and blocks continuing", () => {
    const gone: CartLine = { dessertId: 9, variantId: "old", quantity: 4, name: "Old cake" }
    const state = resolveCart([...cart, gone], catalogue, true)
    expect(state.unavailable).toEqual([{ key: "9:old", line: gone }])
    expect(state.subtotal).toBe(10500)
    expect(state.canContinue).toBe(false)
  })

  it("cannot continue with an empty cart or while ordering is off", () => {
    expect(resolveCart([], catalogue, true).canContinue).toBe(false)
    expect(resolveCart(cart, catalogue, false).canContinue).toBe(false)
  })

  it("ignores a price the browser might have stored", () => {
    const tampered = [{ ...cart[0]!, price: 1 }] as unknown as readonly CartLine[]
    expect(resolveCart(tampered, catalogue, true).subtotal).toBe(7000)
  })
})

describe("refreshNames", () => {
  it("renames known lines and returns the same array when nothing changes", () => {
    const cart = [{ dessertId: 1, variantId: "v-choc", quantity: 1, name: "Marquesa · Chocolat" }]
    const renamed = refreshNames(cart, catalogue)
    expect(renamed[0]?.name).toBe("Marquesa · Chocolate")
    expect(refreshNames(renamed, catalogue)).toBe(renamed)
  })

  it("keeps the last known name of an unavailable line", () => {
    const cart = [{ dessertId: 9, variantId: "old", quantity: 1, name: "Old cake" }]
    expect(refreshNames(cart, catalogue)).toBe(cart)
  })
})

describe("formatCalendarDate", () => {
  it("does not move the day with the timezone", () => {
    expect(formatCalendarDate("2027-01-09", "en")).toBe("Saturday, January 9, 2027")
    expect(formatCalendarDate("2027-01-01", "en")).toContain("January 1, 2027")
    expect(formatCalendarDate("2027-01-09", "fr")).toContain("9 janvier 2027")
  })

  it("returns a malformed value unchanged", () => {
    expect(formatCalendarDate("soon", "en")).toBe("soon")
  })
})

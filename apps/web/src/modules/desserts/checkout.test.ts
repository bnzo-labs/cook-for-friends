import { afterEach, expect, it, vi } from "vitest"
import type { Dessert, DessertSetting, DessertOrder } from "@/payload-types"
import { chooseWindow, parseCart, price, sessionParams } from "./checkout"
import { defaults } from "./collections/settings"

const settings: DessertSetting = {
  id: 1,
  orderingOpen: true,
  pickupDays: ["4"],
  deliveryDays: ["4"],
  deliveryWindows: defaults("delivery", "en"),
  pickupWindows: defaults("pickup", "en"),
  deliveryArea: ["H"],
  pickupAddress: "Counter",
  noticeHours: 0,
  horizonDays: 7,
  ordersPerWindow: 1,
  minimumOrder: 500,
  deliveryFee: 300,
  refundNoticeHours: 24,
}
const line = { dessertId: 2, variantId: "a", quantity: 1, unitPrice: 1 }
const body = {
  locale: "en",
  name: "Test",
  phone: "1234567",
  email: "order@example.org",
  address: "Sample street",
  postalCode: "H2X 1A1",
  method: "delivery",
  date: "2026-03-05",
  windowKey: "morning",
  lines: [line, line],
  total: 1,
}
const cart = parseCart(body)
function product(): Dessert {
  const timestamps = { createdAt: "", updatedAt: "" }
  return {
    ...timestamps,
    id: 2,
    title: "Pie",
    slug: "pie",
    description: "Pie",
    status: "published",
    variants: [
      {
        id: "a",
        active: true,
        price: 250,
        size: "Large",
        flavour: { ...timestamps, id: 3, name: "Lime", active: true },
      },
    ],
  }
}
afterEach(() => vi.unstubAllEnvs())
it("merges variants, ignores supplied prices and excludes fees from the minimum", () => {
  expect(cart.lines).toEqual([{ dessertId: 2, variantId: "a", quantity: 2 }])
  expect(price(cart, [product()], settings)).toMatchObject({ total: 800, deliveryFee: 300 })
  expect(() => price(cart, [product()], { ...settings, minimumOrder: 501 })).toThrow("UNDER_MINIMUM")
  expect(parseCart({ ...body, method: "pickup", postalCode: undefined, address: undefined }).method).toBe("pickup")
  const pickup = price({ ...cart, method: "pickup" }, [product()], settings)
  expect(pickup).toMatchObject({ total: 500, deliveryFee: 0, pickupAddress: "Counter" })
  expect(pickup).not.toHaveProperty("address")
  expect(pickup).not.toHaveProperty("postalCode")
})
it("bounds raw and combined lines", () => {
  for (const lines of [[], Array(31).fill(line), [line, { ...line, quantity: 99 }], [{ ...line, quantity: 0 }]])
    expect(() => parseCart({ ...body, lines })).toThrow("VALIDATION")
})
it.each([
  ["H", "INVALID_POSTAL_CODE"],
  ["H2D1A2", "INVALID_POSTAL_CODE"],
  ["G1A1A1", "OUTSIDE_DELIVERY_AREA"],
])("rejects %s", (postalCode, error) => {
  expect(() => price({ ...cart, postalCode }, [product()], settings)).toThrow(error)
})
it("requires a street address and distinguishes unavailable items", () => {
  expect(() => price({ ...cart, address: " " }, [product()], settings)).toThrow("ADDRESS_REQUIRED")
  expect(() => price(cart, [], settings)).toThrow("DESSERT_UNAVAILABLE")
  const d = product()
  d.variants[0]!.flavour = 3
  expect(() => price(cart, [d], settings)).toThrow("FLAVOUR_UNAVAILABLE")
  d.variants[0]!.active = false
  expect(() => price(cart, [d], settings)).toThrow("VARIANT_UNAVAILABLE")
})
it("distinguishes notice, closure and capacity with the shared schedule", () => {
  const now = new Date("2026-03-05T04:30Z")
  expect(() => chooseWindow(cart, { ...settings, noticeHours: 12 }, {}, now)).toThrow("WINDOW_TOO_EARLY")
  expect(() => chooseWindow(cart, { ...settings, closedDates: [cart.date] }, {}, now)).toThrow("WINDOW_CLOSED")
  expect(() => chooseWindow(cart, settings, { delivery: { [cart.date]: { morning: 1 } } }, now)).toThrow(
    "WINDOW_FULL",
  )
})
it("sends localized products, tax codes and only references in all metadata", () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.org")
  const order = {
    ...cart,
    ...price(cart, [product()], settings),
    id: 4,
    cartToken: "token",
  } as unknown as DessertOrder
  const params = sessionParams(
    order,
    { ...settings, dessertTaxCategory: "txcd_1", deliveryTaxCategory: " " },
    2000,
    true,
  )
  expect(sessionParams(order, settings, 2000, false)).not.toHaveProperty("automatic_tax")
  expect(params.line_items).toMatchObject([
    {
      quantity: 2,
      price_data: { unit_amount: 250, product_data: { name: "Pie — Lime — Large", tax_code: "txcd_1" } },
    },
    { quantity: 1, price_data: { unit_amount: 300, product_data: { name: "Delivery" } } },
  ])
  expect(params.line_items?.[1]?.price_data?.product_data).not.toHaveProperty("tax_code")
  expect(params.automatic_tax?.enabled).toBe(true)
  for (const metadata of [
    params.metadata,
    params.payment_intent_data?.metadata,
    params.invoice_creation?.invoice_data?.metadata,
  ])
    expect(metadata).toEqual({ kind: "dessert", orderId: "4", cartToken: "token" })
  expect(params.cancel_url).toBe("https://example.org/en/desserts/cart")
})

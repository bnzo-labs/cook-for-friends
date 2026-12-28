import { expect, it, vi } from "vitest"
import { renderDessert } from "../templates/dessert"

vi.mock("@/lib/env", () => ({ clientEnv: { NEXT_PUBLIC_SITE_URL: "https://example.org" } }))

const order = {
  number: "D123", total: 500, taxGst: 0, taxQst: 0, deliveryFee: 100,
  date: "2030-01-01", window: "Morning", method: "delivery" as const, address: "Street",
  lines: [{ name: "Pie", flavour: "Apple", quantity: 2, unitPrice: 200 }],
}

it.each([["fr", "1 janvier 2030"], ["en", "January 1, 2030"]] as const)(
  "renders localized dates and customer layout in %s", async (locale, date) => {
    for (const kind of ["paid", "oversell", "cancelled"] as const) {
      const { html, text } = await renderDessert(locale, kind === "paid"
        ? { ...order, kind }
        : { kind, number: order.number, total: order.total })
      expect(html).toContain(`lang="${locale}"`)
      expect(text).toContain("info@cookforfriends.ca")
      if (kind === "paid") expect(text).toContain(date)
    }
  },
)

it("shows a Spanish date, separate contact lines and an admin link", async () => {
  const { html, text } = await renderDessert("fr", {
    ...order, kind: "owner", orderId: 42, contact: "Buyer\n1234567\nbuyer@example.org",
  })
  expect(text).toContain("1 de enero de 2030")
  expect(text).not.toContain(order.date)
  expect(html).toContain("<p>Buyer</p><p>1234567</p><p>buyer@example.org</p>")
  expect(html).toContain("https://example.org/admin/collections/dessert-orders/42")
})

it.each(["fr", "en"] as const)("uses the switch or recorded taxes on %s receipts", async locale => {
  const receipt = { ...order, kind: "paid" as const }
  const labels = locale === "fr" ? /TPS|TVQ/ : /GST|QST/
  expect((await renderDessert(locale, receipt)).text).not.toMatch(labels)
  expect((await renderDessert(locale, { ...receipt, chargeTaxes: true })).text).toMatch(labels)
  expect((await renderDessert(locale, { ...receipt, taxGst: 25 })).text).toMatch(labels)
})

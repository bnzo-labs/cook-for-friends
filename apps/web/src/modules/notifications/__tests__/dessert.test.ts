import { expect, it } from "vitest"
import { renderDessert } from "../templates/dessert"

it.each(["fr", "en"] as const)("explains late refunds in %s", async locale => {
  const { text } = await renderDessert(locale, { number: "D123", kind: "oversell", total: 500 })
  expect(text).toContain(locale === "fr" ? "créneau" : "time slot")
  expect(text).toContain(locale === "fr" ? "remboursement" : "refund")
  expect(text).toContain("D123")
})

it.each([
  ["fr", "remboursé", "annulée"],
  ["en", "refunded", "cancelled"],
] as const)("says refunded, not cancelled, with the amount in %s", async (locale, word, banned) => {
  const full = await renderDessert(locale, { number: "D123", kind: "refunded", total: 1000, amount: 1000 })
  expect(full.subject.toLowerCase()).toContain(word.slice(0, 7))
  expect(full.text.toLowerCase()).not.toContain(banned)
  expect(full.text).toMatch(/10[.,]00/)
  expect(full.text).not.toMatch(/earlier|antérieur/)
  const rest = await renderDessert(locale, { number: "D123", kind: "refunded", total: 1000, amount: 600 })
  expect(rest.text).toMatch(/6[.,]00/)
  expect(rest.text).not.toMatch(/10[.,]00/)
  expect(rest.text).toMatch(/earlier|antérieur/)
})

it("renders Spanish owner details and escapes the delivery address", async () => {
  const { html, text } = await renderDessert("en", {
    number: "D123", kind: "owner", chargeTaxes: true, total: 500, taxGst: 0, taxQst: 0, deliveryFee: 100,
    date: "2030-01-01", window: "Morning", method: "delivery", address: "<script>test</script>",
    lines: [{ name: "Pie", flavour: "Apple", quantity: 2, unitPrice: 200 }],
  })
  expect(html).not.toContain("<script>")
  for (const word of ["Entrega", "2030-01-01", "Morning", "Apple", "Gastos de entrega", "GST", "QST", "Total"])
    expect(text).toContain(word)
})

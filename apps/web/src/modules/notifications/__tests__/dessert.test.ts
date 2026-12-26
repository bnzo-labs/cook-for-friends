import { expect, it } from "vitest"
import { renderDessert } from "../templates/dessert"

it.each(["fr", "en"] as const)("explains late refunds in %s", async locale => {
  const { text } = await renderDessert(locale, { number: "D123", kind: "oversell", total: 500 })
  expect(text).toContain(locale === "fr" ? "créneau" : "time slot")
  expect(text).toContain(locale === "fr" ? "remboursement" : "refund")
  expect(text).toContain("D123")
})

it("renders Spanish owner details and escapes the delivery address", async () => {
  const { html, text } = await renderDessert("en", {
    number: "D123", kind: "owner", total: 500, taxGst: 0, taxQst: 0, deliveryFee: 100,
    date: "2030-01-01", window: "Morning", method: "delivery", address: "<script>test</script>",
    lines: [{ name: "Pie", flavour: "Apple", quantity: 2, unitPrice: 200 }],
  })
  expect(html).not.toContain("<script>")
  for (const word of ["Entrega", "2030-01-01", "Morning", "Apple", "Gastos de entrega", "GST", "QST", "Total"])
    expect(text).toContain(word)
})

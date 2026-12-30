import type { ComponentProps } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { MoneyDisplay } from "./MoneyDisplay"

it("shows the same CAD amount alongside Spanish and English labels", () => {
  for (const language of ["es", "en"] as const) {
    const label = { es: "Descuento", en: "Discount" }
    const props = {
      field: { name: "discountTotal", label },
      siblingData: { discountTotal: 5000 },
      i18n: { language },
    } as unknown as ComponentProps<typeof MoneyDisplay>
    const html = renderToStaticMarkup(<MoneyDisplay {...props} />)
    expect(html).toContain(label[language])
    expect(html).toContain("$50.00")
  }
})

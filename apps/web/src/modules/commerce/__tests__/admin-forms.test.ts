import { createElement } from "react"
import type { Field } from "payload"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { Courses } from "../../catalog/collections/courses"
import { Lessons } from "../../catalog/collections/lessons"
import { Sessions } from "../../catalog/collections/sessions"
import { SiteSettings } from "../../catalog/globals/site-settings"
import { MoneyDisplay } from "../admin/MoneyDisplay"
import { DiscountCodes } from "../collections/discount-codes"
import { Enrollments } from "../collections/enrollments"
import { Orders } from "../collections/orders"
import { SeatHolds } from "../collections/seat-holds"

function flatten(fields: Field[]): Field[] {
  return fields.flatMap(field => [
    field,
    ...("fields" in field ? flatten(field.fields) : []),
    ...(field.type === "tabs" ? field.tabs.flatMap(tab => flatten(tab.fields)) : []),
  ])
}

for (const config of [Sessions, Courses, Lessons, SiteSettings, Orders, SeatHolds, Enrollments, DiscountCodes]) {
  it(`${config.slug} respects required flags in custom validators`, async () => {
    for (const field of flatten(config.fields)) {
      if (!("validate" in field && field.validate) || !("name" in field) || ("virtual" in field && field.virtual)) continue
      for (const value of [null, undefined]) {
        const result = await field.validate(value as never, { ...field, req: { i18n: { language: "es" } }, siblingData: {} } as never)
        expect.soft(result, field.name).toEqual(field.required ? expect.any(String) : true)
      }
    }
  })
}

it.each([
  ["es", "Selecciona un curso"],
  ["en", "Course required"],
  ["fr", "Cours requis"],
])("class errors use only %s", async (language, courseError) => {
  for (const [name, value] of [["course", null], ["endsAt", "2026-01-01"], ["capacity", 0], ["capacity", 2.5]]) {
    const field = Sessions.fields.find(f => "name" in f && f.name === name)!
    if (!("validate" in field && field.validate)) throw Error(String(name))
    const result = await field.validate(value as never, { req: { i18n: { language } }, siblingData: { startsAt: "2026-01-02" } } as never)
    expect(result).toEqual(expect.any(String))
    if (name === "course") expect(result).toBe(courseError)
    expect(result).not.toContain(" / ")
  }
})

it("allows both staff roles to read orders only", async () => {
  for (const role of ["admin", "staff"]) {
    const args = { req: { user: { id: 1, role, collection: "users" } } } as never
    expect(await Orders.access!.read!(args)).toBe(true)
    expect(await Orders.access!.update!(args)).toBe(false)
  }
})

it("locks and translates order fields, rows and options", () => {
  const translated = { es: expect.any(String), en: expect.any(String), fr: expect.any(String) }
  for (const field of flatten(Orders.fields)) {
    expect(field.admin).toMatchObject({ readOnly: true })
    expect(field).toMatchObject({ label: translated })
    if ("name" in field && field.name === "number") expect(field.admin).not.toHaveProperty("description")
    if (field.admin && "description" in field.admin && field.admin.description) expect(field.admin.description).toMatchObject(translated)
    if (field.type === "array") expect(field.labels).toMatchObject({ singular: translated, plural: translated })
    if (field.type === "select") for (const option of field.options) expect(option).toMatchObject({ label: translated })
  }
})

it("renders Spanish amounts", async () => {
  const field = Orders.fields.find(f => "name" in f && f.name === "discountTotal")
  const output = createElement(MoneyDisplay, { field, siblingData: { discountTotal: 100 }, i18n: { language: "es" } } as never)
  expect(renderToStaticMarkup(output)).toContain("Descuento")
})

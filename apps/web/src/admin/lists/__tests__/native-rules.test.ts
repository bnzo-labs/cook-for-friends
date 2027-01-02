import type { Field } from "payload"
import { expect, it } from "vitest"

import { Courses } from "../../../modules/catalog/collections/courses"
import { DiscountCodes } from "../../../modules/commerce/collections/discount-codes"
import { addLabel, hasLocalizedFields } from "../native-rules"

it("finds translated text at any depth", () => {
  const plain: Field[] = [{ name: "code", type: "text" }]
  const nested: Field[] = [{ type: "row", fields: [{ name: "g", type: "group", fields: [{ name: "t", type: "text", localized: true }] }] }]
  const inTab: Field[] = [{ type: "tabs", tabs: [{ label: "A", fields: [{ name: "t", type: "text", localized: true }] }] }]
  expect(hasLocalizedFields(plain)).toBe(false)
  expect(hasLocalizedFields(nested)).toBe(true)
  expect(hasLocalizedFields(inTab)).toBe(true)
  expect(hasLocalizedFields(undefined)).toBe(false)
})

it("knows which real collections show translated text", () => {
  expect(hasLocalizedFields(Courses.fields)).toBe(true)
  expect(hasLocalizedFields(DiscountCodes.fields)).toBe(false)
})

it("names the thing in both languages", () => {
  expect(addLabel("en", "Course")).toBe("Add course")
  expect(addLabel("es", "Curso")).toBe("Añadir curso")
})

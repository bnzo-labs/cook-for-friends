import type { NumberField } from "payload"
import { validateInteger, type ValidationContext } from "@/lib/validation"

export { validateInteger }

export function validateCents(value: unknown, ctx: ValidationContext = {}): true | string {
  return validateInteger(0)(value, ctx)
}

type MoneyOpts = Omit<NumberField, "type" | "name" | "hasMany" | "validate"> & { name: string }

/**
 * Money in cents (CAD, integer, ≥ 0), shown READ-ONLY in dollars in the admin (W4-07): the
 * edit view renders `MoneyDisplay` (e.g. "45,00 $"), the list view `MoneyCell`. Commerce money
 * is written by the webhook / seat logic, never typed by staff.
 */
export function moneyField({ admin, ...rest }: MoneyOpts): NumberField {
  return {
    type: "number",
    min: 0,
    ...rest,
    validate: validateCents,
    admin: {
      step: 1,
      ...admin,
      readOnly: true,
      components: {
        Cell: "/modules/commerce/admin/MoneyCell#MoneyCell",
        Field: "/modules/commerce/admin/MoneyDisplay#MoneyDisplay",
        ...admin?.components,
      },
    },
  } as NumberField
}

export { applyDollarMirror, dollarsField, dollarsToCents, validateDollars } from "@/lib/dollars"

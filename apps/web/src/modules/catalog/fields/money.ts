import type { NumberField } from "payload"
import { validateInteger, type ValidationContext, message } from "@/lib/validation"

export { validateInteger }

/** C-1 (W4-03c): $100,000 cap in cents (mirrors validateDollars MAX_DOLLARS). Staff-only but
 * enforceable here since the dollars max was dead code (the mirror strips the virtual field
 * before Payload field validation runs). Max 10_000_000 cents = $100,000 CAD.
 */
export const MAX_CENTS = 10_000_000

export function validateCents(value: unknown, ctx: ValidationContext = {}): true | string {
  if (typeof value === "number" && value > MAX_CENTS) {
    return message(ctx, `Importe demasiado alto (máx. $${MAX_CENTS / 100})`, `Amount too high (max $${MAX_CENTS / 100})`, `Montant trop élevé (max. ${MAX_CENTS / 100} $)`)
  }
  return validateInteger(0)(value, ctx)
}

type MoneyOpts = Omit<NumberField, "type" | "name" | "hasMany" | "validate"> & { name: string }

/** Money in cents (CAD, integer, ≥ 0) with a `$` formatted admin cell. */
export function moneyField({ admin, ...rest }: MoneyOpts): NumberField {
  return {
    type: "number",
    min: 0,
    ...rest,
    validate: validateCents,
    admin: {
      step: 1,
      description: { fr: "Montant en cents (CAD), utilisé par l’API. Ex. : 4500 = 45,00 $", en: "Amount in cents (CAD), API use. E.g. 4500 = $45.00" },
      ...admin,
      components: {
        Cell: "/modules/catalog/admin/MoneyCell#MoneyCell",
        ...admin?.components,
      },
    },
  } as NumberField
}

export { applyDollarMirror, dollarsField, dollarsToCents, validateDollars } from "@/lib/dollars"

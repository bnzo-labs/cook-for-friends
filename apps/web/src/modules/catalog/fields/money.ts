import type { NumberField } from "payload"

/** C-1 (W4-03c): $100,000 cap in cents (mirrors validateDollars MAX_DOLLARS). Staff-only but
 * enforceable here since the dollars max was dead code (the mirror strips the virtual field
 * before Payload field validation runs). Max 10_000_000 cents = $100,000 CAD.
 */
export const MAX_CENTS = 10_000_000

/** Validates an integer amount in cents ≥ 0, max MAX_CENTS. Exported for unit tests. */
export function validateCents(value: unknown): true | string {
  if (value === null || value === undefined) return true
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return "Montant entier en cents requis / Amount must be an integer in cents"
  }
  if (value < 0) return "Le montant doit être ≥ 0 / Amount must be ≥ 0"
  if (value > MAX_CENTS) return `Montant trop élevé (max. ${MAX_CENTS / 100} $) / Amount too high (max $${MAX_CENTS / 100})`
  return true
}

/** Integer validator for counts, positions, etc. */
export function validateInteger(min: number) {
  return (value: unknown): true | string => {
    if (value === null || value === undefined) return true
    if (typeof value !== "number" || !Number.isInteger(value)) {
      return "Nombre entier requis / Integer required"
    }
    if (value < min) return `Doit être ≥ ${min} / Must be ≥ ${min}`
    return true
  }
}

type MoneyOpts = Omit<NumberField, "type" | "name" | "hasMany" | "validate"> & { name: string }

/** Money in cents (CAD, integer, ≥ 0) with a `$` formatted admin cell. */
export function moneyField({ admin, ...rest }: MoneyOpts): NumberField {
  return {
    type: "number",
    min: 0,
    ...rest,
    validate: (value: unknown) => validateCents(value),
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

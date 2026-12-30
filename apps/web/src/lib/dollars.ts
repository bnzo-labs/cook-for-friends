import { message as validationMessage, type ValidationContext } from "./validation"
import { ValidationError, type TextField } from "payload"

const MAX_DOLLARS = 100_000

/**
 * Dollars (≥ 0, at most 2 decimals) → integer cents without float drift.
 * `null` when empty; `NaN` when not a valid amount.
 */
export function dollarsToCents(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value !== "string" && typeof value !== "number") return Number.NaN
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(String(value))
  if (!match) return Number.NaN
  const cents = Number(match[1] + (match[2] ?? "").padEnd(2, "0"))
  return Number.isSafeInteger(cents) ? cents : Number.NaN
}

type DollarsOpts = { required?: boolean; cents?: string }

/** Validates a dollars mirror field. Required only when the cents value is missing too (API writes send cents). */
export function validateDollars(
  value: unknown,
  { siblingData, req }: ValidationContext & { siblingData: Record<string, unknown> },
  opts: DollarsOpts = {},
): true | string {
  if (value === null || value === undefined) {
    const centsMissing = opts.cents ? siblingData?.[opts.cents] === null || siblingData?.[opts.cents] === undefined : true
    return opts.required && centsMissing ? validationMessage({ req }, "Importe obligatorio", "Amount required", "Montant requis") : true
  }
  const cents = dollarsToCents(value)
  if (cents === null || Number.isNaN(cents)) return validationMessage({ req }, "Importe en dólares, máximo 2 decimales (ej. 45,50)", "Dollar amount, 2 decimals max (e.g. 45.50)", "Montant en dollars, 2 décimales max. (ex. 45,50)")
  if (cents > MAX_DOLLARS * 100) return validationMessage({ req }, `Importe demasiado alto (máx. $${MAX_DOLLARS})`, `Amount too high (max $${MAX_DOLLARS})`, `Montant trop élevé (max. ${MAX_DOLLARS} $)`)
  return true
}

type Row = Record<string, unknown>

/**
 * Copies admin-entered dollars into the cents field; the dollars key is removed (virtual).
 * Dollars win only when they differ from the stored cents (an admin edit); an API write that
 * changes cents and echoes a stale dollars value keeps its cents. Reject invalid input before Payload can coerce it
 * into a number on the hidden cents field. Returns a new object.
 */
export function applyDollarMirror(data: Row, originalDoc: Row | undefined, pairs: [dollars: string, cents: string][], req?: ValidationContext["req"]): Row {
  let out: Row = { ...data }
  for (const [d, c] of pairs) {
    if (!(d in out)) continue
    const { [d]: dollars, ...rest } = out
    out = rest
    const message = validateDollars(dollars, { siblingData: data, req })
    if (message !== true) throw new ValidationError({ errors: [{ path: d, message }] })
    const cents = dollarsToCents(dollars)
    const stored = originalDoc?.[c]
    if (cents === null) continue
    if (cents !== stored) out = { ...out, [c]: cents }
  }
  return out
}

type DollarsFieldOpts = {
  name: string
  /** The cents field this mirrors. */
  cents: string
  label: { fr: string; en: string; es?: string }
  required?: boolean
  /** Cents default to show while the document has never been saved (Payload fills the cents default after this hook runs). */
  defaultCents?: number
  description?: { fr: string; en: string; es?: string }
  /** Show (and read) the mirror only when this holds for the sibling data. */
  when?: (sibling: Row) => boolean
}

/** Virtual (no column) text field in dollars mirroring a cents field; staff type 45 or 45,50. */
export function dollarsField(o: DollarsFieldOpts): TextField {
  const when = o.when
  const defaultDesc = { fr: "En dollars canadiens. Ex. : 45 ou 45,50", en: "In Canadian dollars. E.g. 45 or 45.50" }
  return {
    name: o.name,
    type: "text",
    virtual: true,
    label: o.label,
    admin: {
      // Payload defaults virtual fields to read-only during config sanitization.
      readOnly: false,
      description: o.description ?? defaultDesc,
      ...(when ? { condition: (_data: unknown, sibling: Row) => when(sibling ?? {}) } : {}),
    },
    hooks: {
      afterRead: [
        ({ siblingData, data }: { siblingData: Row; data?: Row }) => {
          if (when && !when(siblingData ?? {})) return null
          const v = siblingData?.[o.cents] ?? (data?.id ? undefined : o.defaultCents)
          return typeof v === "number" && Number.isFinite(v) ? String(v / 100) : null
        },
      ],
    },
    validate: ((value: unknown, args: ValidationContext & { siblingData: Row }) => {
      if (when && !when(args?.siblingData ?? {})) return true
      return validateDollars(value, { siblingData: args?.siblingData ?? {}, req: args?.req }, { required: o.required, cents: o.cents })
    }) as TextField["validate"],
  } as TextField
}

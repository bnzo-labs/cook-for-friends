/** Maps the quotes API refusal (`error.details`, `error.messageKey`) to per-field and form-level messages. */

export const FIELDS = [
  "name",
  "phone",
  "email",
  "eventType",
  "eventTypeOther",
  "eventDate",
  "guests",
  "idea",
  "photos",
] as const
export type Field = (typeof FIELDS)[number]

/** Keys that exist under `quotes.errors` in both catalogues. */
const KNOWN = new Set([
  "name",
  "phone",
  "email",
  "eventType",
  "eventTypeOther",
  "guests",
  "idea",
  "locale",
  "closed",
  "invalid",
  "other",
  "date",
  "count",
  "size",
  "image",
  "limited",
])

const PREFIX = "quotes.errors."

export type Refusal = {
  /** Message key (under `quotes.errors`) per field. */
  fields: Partial<Record<Field, string>>
  /** Form-level key (under `quotes.errors`), or null when fields explain everything. */
  general: string | null
}

const keyOf = (messageKey: unknown): string | null => {
  if (typeof messageKey !== "string" || !messageKey.startsWith(PREFIX)) return null
  const key = messageKey.slice(PREFIX.length)
  return KNOWN.has(key) ? key : null
}

export function parseRefusal(body: unknown, status: number): Refusal {
  const error = (body as { error?: { messageKey?: unknown; details?: unknown } } | null)?.error
  const fields: Refusal["fields"] = {}
  if (Array.isArray(error?.details)) {
    for (const item of error.details as Array<{ path?: unknown; messageKey?: unknown }>) {
      const key = keyOf(item?.messageKey)
      const path = item?.path
      if (key && typeof path === "string" && (FIELDS as readonly string[]).includes(path)) {
        fields[path as Field] ??= key
      }
    }
  }
  if (Object.keys(fields).length > 0) return { fields, general: null }
  const key = keyOf(error?.messageKey)
  if (status === 413) return { fields, general: "size" }
  if (status === 429) return { fields, general: "limited" }
  return { fields, general: key }
}

import { getTranslation } from "@payloadcms/translations"
import Link from "next/link"
import type { DefaultServerCellComponentProps } from "payload"

type Words = { es: string; en: string }

/** The words for every status the admin knows. Anything else falls back to the field's own option label. */
const STATUS_WORDS: Record<string, Words> = {
  /* courses, products */
  draft: { es: "Borrador", en: "Draft" },
  published: { es: "Publicado", en: "Published" },
  archived: { es: "Archivado", en: "Archived" },
  /* sessions */
  scheduled: { es: "Programada", en: "Scheduled" },
  cancelled: { es: "Cancelada", en: "Cancelled" },
  completed: { es: "Completada", en: "Completed" },
  /* orders, comments */
  pending: { es: "Pendiente", en: "Pending" },
  paid: { es: "Pagado", en: "Paid" },
  refunded: { es: "Reembolsado", en: "Refunded" },
  partially_refunded: { es: "Remb. parcial", en: "Part. refunded" },
}

/** Statuses that wait for her to act. Only these are drawn in amber; every other status is a plain word. */
export const NEEDS_ATTENTION = new Set(["pending", "new", "failed"])

type I18n = DefaultServerCellComponentProps["i18n"]
type OptionLike = { value?: unknown; label?: unknown }

function optionLabel(field: unknown, value: string, i18n: I18n): string | null {
  const options = (field as { options?: unknown[] } | undefined)?.options
  const hit = options?.find((o): o is OptionLike => typeof o === "object" && o !== null && (o as OptionLike).value === value)
  if (!hit?.label) return null
  try {
    const text = getTranslation(hit.label as Parameters<typeof getTranslation>[0], i18n)
    return typeof text === "string" ? text : null
  } catch {
    return null
  }
}

/** The field's own translated option first (a cancelled order is "Cancelado"), the shared words as fallback. */
export function statusWord(value: string, language: string | undefined, field?: unknown, i18n?: I18n): string {
  const own = i18n ? optionLabel(field, value, i18n) : null
  if (own) return own
  const known = STATUS_WORDS[value]
  if (known) return language === "en" ? known.en : known.es
  return value
}

/**
 * The status column in every list: a plain word, amber only when it needs her.
 * When it is the first column, Payload hands us `link` and we must keep the link to the record
 * (a custom cell replaces the one that holds it).
 * (Kept under its old file name so collections keep pointing at the same component.)
 */
export function StatusPillCell({ cellData, i18n, field, link, linkURL, collectionSlug, rowData, payload }: DefaultServerCellComponentProps) {
  const value = typeof cellData === "string" ? cellData : ""
  const word = value ? statusWord(value, i18n.language, field, i18n) : ""
  const text = value ? (
    <span className={NEEDS_ATTENTION.has(value) ? "cff-status cff-status--amber" : "cff-status"}>{word}</span>
  ) : null
  if (!link) return text
  const admin = payload?.config?.routes?.admin ?? "/admin"
  const id = (rowData as { id?: string | number } | undefined)?.id
  const href = linkURL ?? (id !== undefined ? `${admin}/collections/${collectionSlug}/${encodeURIComponent(String(id))}` : undefined)
  if (!href) return text
  return (
    <Link href={href} prefetch={false}>
      {text ?? <span className="cff-status">—</span>}
    </Link>
  )
}

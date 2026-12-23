import type { DefaultServerCellComponentProps } from "payload"

/** Formats an integer amount in cents as CAD for the admin list view. */
export function formatCents(value: unknown, locale = "es-419"): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—"
  return new Intl.NumberFormat(locale, { style: "currency", currency: "CAD" }).format(value / 100)
}

export function MoneyCell({ cellData, i18n }: DefaultServerCellComponentProps) {
  return <span>{formatCents(cellData, i18n.language === "en" ? "en-CA" : "es-419")}</span>
}

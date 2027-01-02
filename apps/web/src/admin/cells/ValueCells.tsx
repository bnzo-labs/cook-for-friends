import type { DefaultServerCellComponentProps } from "payload"

import { langOf } from "../frame/strings"
import { discountText, dollars } from "../lists/native-rules"

type Row = Record<string, unknown> | undefined

/** A course price: "$110.00", or "No price" / "Sin precio". Reads the stored cents, not the dollars mirror. */
export function PriceCell({ cellData, rowData, i18n }: DefaultServerCellComponentProps) {
  const lang = langOf(i18n?.language)
  const cents = (rowData as Row)?.price
  const fromMirror = typeof cellData === "string" && cellData !== "" && Number.isFinite(Number(cellData)) ? Math.round(Number(cellData) * 100) : null
  return <span>{dollars(typeof cents === "number" ? cents : fromMirror, lang === "en" ? "No price" : "Sin precio")}</span>
}

/** A discount: "10%" for a percent code, "$110.00" for an amount code (the stored value is cents). */
export function DiscountValueCell({ cellData, rowData }: DefaultServerCellComponentProps) {
  return <span>{discountText((rowData as Row)?.kind, cellData)}</span>
}

/** A yes/no box as a word, never `true`. */
export function YesNoCell({ cellData, i18n }: DefaultServerCellComponentProps) {
  const en = langOf(i18n?.language) === "en"
  return <span>{cellData === true ? (en ? "Yes" : "Sí") : en ? "No" : "No"}</span>
}

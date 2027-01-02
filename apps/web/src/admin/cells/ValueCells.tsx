import type { DefaultServerCellComponentProps } from "payload"

import { langOf } from "../frame/strings"
import { dateWithYear } from "../home/format"
import { dayKeyOf } from "../home/week"
import { discountText, dollars } from "../lists/native-rules"
import { withRowLink } from "./RowLink"

type Props = DefaultServerCellComponentProps
type Row = Record<string, unknown> | undefined

/** Money, percents, words and dates never break across lines, and keep the size of the rest of the row. */
const nowrap = { whiteSpace: "nowrap" } as const

const show = (text: string, props: Props) => <>{withRowLink(<span style={nowrap}>{text}</span>, props)}</>

/** A course price: "$110.00", or "No price" / "Sin precio". Reads the stored cents, not the dollars mirror. */
export function PriceCell(props: Props) {
  const { cellData, rowData, i18n } = props
  const lang = langOf(i18n?.language)
  const cents = (rowData as Row)?.price
  const fromMirror = typeof cellData === "string" && cellData !== "" && Number.isFinite(Number(cellData)) ? Math.round(Number(cellData) * 100) : null
  return show(dollars(typeof cents === "number" ? cents : fromMirror, lang === "en" ? "No price" : "Sin precio"), props)
}

/** A discount: "10%" for a percent code, "$110.00" for an amount code (the stored value is cents). */
export function DiscountValueCell(props: Props) {
  return show(discountText((props.rowData as Row)?.kind, props.cellData), props)
}

/** A yes/no box as a word, never `true`. */
export function YesNoCell(props: Props) {
  const en = langOf(props.i18n?.language) === "en"
  return show(props.cellData === true ? (en ? "Yes" : "Sí") : "No", props)
}

/** A day as Orders writes it: the Montréal day, with the year when it is not this year. Empty is "—". */
function dayText(cellData: unknown, props: Props): string {
  if (typeof cellData !== "string" || cellData === "" || Number.isNaN(new Date(cellData).getTime())) return "—"
  return dateWithYear(dayKeyOf(cellData), langOf(props.i18n?.language))
}

/** When a discount code expires, written like the dates in Orders. */
export function ExpiryCell(props: Props) {
  return show(dayText(props.cellData, props), props)
}

/** When a record was created, written like the dates in Orders. */
export function CreatedCell(props: Props) {
  return show(dayText(props.cellData, props), props)
}

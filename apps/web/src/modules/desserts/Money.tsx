import { getTranslation } from "@payloadcms/translations"
import type { DefaultServerCellComponentProps, NumberFieldServerProps } from "payload"

export function dollars(value: unknown, language: string) {
  if (typeof value !== "number") return "—"
  return new Intl.NumberFormat(language === "fr" ? "fr-CA" : language === "en" ? "en-CA" : "es-419",
    { style: "currency", currency: "CAD", currencyDisplay: "narrowSymbol" }).format(value / 100)
}

export function MoneyField({ field, siblingData, i18n }: NumberFieldServerProps) {
  return <div className="field-type"><div className="field-label">{getTranslation(field.label || field.name, i18n)}</div>
    <strong>{dollars(siblingData?.[field.name], i18n.language)}</strong></div>
}

export function MoneyCell({ cellData, i18n }: DefaultServerCellComponentProps) {
  return <span>{dollars(cellData, i18n.language)}</span>
}

export function ArrayCell({ cellData, i18n }: DefaultServerCellComponentProps) {
  if (!Array.isArray(cellData) || !cellData.length) return <>—</>
  return <>{cellData.map((row, index) => <div key={index}>
    {row.quantity && row.quantity + " × "}{dollars(row.unitPrice ?? row.amount, i18n.language)}
  </div>)}</>
}

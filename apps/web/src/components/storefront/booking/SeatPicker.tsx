"use client"

import { useId } from "react"
import { useTranslations } from "next-intl"
import { formatCents, lineTotalCents, seatNumbers } from "./booking-state"

interface SeatPickerProps {
  /** Most places that can be chosen. */
  max: number
  value: number
  disabled: boolean
  unitPriceCents: number
  currencyLocale: string
  onChange: (next: number) => void
}

/**
 * The places to choose, as in the approved sheet: one disc per number, filled up to the choice.
 * Real radio buttons in a fieldset: arrow keys move the choice, a screen reader hears
 * "2 places, 130 $, 2 of 7".
 */
export function SeatPicker({ max, value, disabled, unitPriceCents, currencyLocale, onChange }: SeatPickerProps) {
  const t = useTranslations("storefront.booking")
  const name = useId()
  return (
    <fieldset className="cls-places" disabled={disabled}>
      <legend>{t("quantity_label")}</legend>
      <div className="cls-seats">
        {seatNumbers(max).map((n) => (
          <label key={n} className={n <= value ? "cls-seat on" : "cls-seat"} style={{ "--i": n - 1 } as React.CSSProperties}>
            <input
              type="radio"
              name={name}
              value={n}
              checked={n === value}
              onChange={() => onChange(n)}
              aria-label={t("seat_label", { count: n, total: formatCents(lineTotalCents(unitPriceCents, n), currencyLocale) })}
              data-seat={n}
            />
            <span className="cls-disc" aria-hidden="true">{n}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

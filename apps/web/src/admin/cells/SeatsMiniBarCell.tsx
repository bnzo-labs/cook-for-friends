"use client"

import type { DefaultCellComponentProps } from "payload"

/**
 * SeatsMiniBarCell — renders "confirmed/capacity" with a mini progress bar.
 * cellData: the capacity field value (number).
 * To show the confirmed count we would need an aggregate join — not available
 * in a pure cell without a custom server cell. For list view we show just
 * the capacity with a friendly label: e.g. "12 plazas".
 *
 * Usage: set as the Cell component for the `capacity` field in sessions.
 */
export function SeatsMiniBarCell({ cellData }: DefaultCellComponentProps) {
  const capacity = typeof cellData === "number" ? cellData : 0

  return (
    <span
      style={{
        fontFamily: '"Nunito", system-ui, sans-serif',
        fontSize: "13px",
        color: "var(--cff-muted, #7a6585)",
        whiteSpace: "nowrap",
      }}
    >
      {capacity} pl.
    </span>
  )
}

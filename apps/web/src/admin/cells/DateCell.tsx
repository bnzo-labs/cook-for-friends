"use client"

import type { DefaultCellComponentProps } from "payload"

/**
 * DateCell — compact formatted date/time cell for list views.
 * Renders "mar 9 dic, 14:00" format (es-419 / America/Toronto).
 */
export function DateCell({ cellData }: DefaultCellComponentProps) {
  if (!cellData || typeof cellData !== "string") return <span>—</span>

  let formatted = cellData
  try {
    const d = new Date(cellData)
    if (!Number.isNaN(d.getTime())) {
      const opts: Intl.DateTimeFormatOptions = {
        timeZone: "America/Toronto",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }
      formatted = new Intl.DateTimeFormat("es-419", opts).format(d)
    }
  } catch {
    /* fall back to raw string */
  }

  return (
    <span
      style={{
        fontFamily: '"Nunito", system-ui, sans-serif',
        fontSize: "13px",
        color: "var(--cff-ink, #1a0d24)",
        whiteSpace: "nowrap",
      }}
    >
      {formatted}
    </span>
  )
}

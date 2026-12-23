import type { DefaultServerCellComponentProps } from "payload"

/**
 * DateCell — compact formatted date/time cell for list views.
 */
export function DateCell({ cellData, i18n }: DefaultServerCellComponentProps) {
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
      formatted = new Intl.DateTimeFormat(i18n.language === "en" ? "en-CA" : "es-419", opts).format(d)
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

"use client"

import { useEffect } from "react"

/**
 * Focus follows the side panel: it moves to the panel's heading when the panel opens,
 * and back to the record in the calendar or list when the panel closes.
 * A list draws each record twice (table and phone cards), so the first one that is visible gets it.
 * `kind` is what the record is (`class`, `order`, `customer`): its rows carry `data-<kind>-id`.
 * Renders nothing.
 */
export function PanelFocus({ recordId, kind = "class", entry, headingId }: { recordId: number; kind?: string; entry?: number | null; headingId: string }) {
  useEffect(() => {
    document.getElementById(headingId)?.focus({ preventScroll: true })
    return () => {
      const rows = document.querySelectorAll<HTMLElement>(`[data-${kind}-id="${recordId}"]`)
      const links = Array.from(rows).filter((el) => el.getClientRects().length > 0)
      const visible = links.find(el => entry && el.getAttribute("href")?.endsWith(`&entry=${entry}`)) ?? links[0]
      visible?.focus({ preventScroll: true })
    }
  }, [recordId, kind, entry, headingId])
  return null
}

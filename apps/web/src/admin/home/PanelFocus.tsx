"use client"

import { useEffect } from "react"

/**
 * Focus follows the class panel: it moves to the panel's heading when the panel opens,
 * and back to the class in the calendar or list when the panel closes.
 * A list draws each class twice (table and phone cards), so the first one that is visible gets it.
 * Renders nothing.
 */
export function PanelFocus({ classId, headingId }: { classId: number; headingId: string }) {
  useEffect(() => {
    document.getElementById(headingId)?.focus({ preventScroll: true })
    return () => {
      const rows = document.querySelectorAll<HTMLElement>(`[data-class-id="${classId}"]`)
      const visible = Array.from(rows).find((el) => el.getClientRects().length > 0)
      visible?.focus({ preventScroll: true })
    }
  }, [classId, headingId])
  return null
}

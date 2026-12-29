"use client"

import { useEffect } from "react"

/**
 * Focus follows the class panel: it moves to the panel's heading when the panel opens,
 * and back to the class in the calendar when the panel closes.
 * Renders nothing.
 */
export function PanelFocus({ classId, headingId }: { classId: number; headingId: string }) {
  useEffect(() => {
    document.getElementById(headingId)?.focus({ preventScroll: true })
    return () => {
      const tile = document.querySelector<HTMLElement>(`[data-class-id="${classId}"]`)
      tile?.focus({ preventScroll: true })
    }
  }, [classId, headingId])
  return null
}

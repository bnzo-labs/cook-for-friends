"use client"

import { useDocumentTitle } from "@payloadcms/ui"
import { useEffect } from "react"

/**
 * Gives the page's own title (the `h1` in the header) these words. Payload sets its title again
 * after its own effects and whenever the document changes, so this repeats until it matches.
 * Renders a hidden marker so the stylesheet can tell which screens use it.
 */
export function SetDocumentTitle({ title, marker }: { title: string; marker: string }) {
  const { title: current, setDocumentTitle } = useDocumentTitle()

  useEffect(() => {
    if (title && current !== title) setDocumentTitle?.(title)
  }, [title, current, setDocumentTitle])

  return <span hidden data-title-marker={marker} />
}

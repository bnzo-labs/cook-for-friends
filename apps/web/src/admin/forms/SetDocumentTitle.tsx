"use client"

import { useDocumentTitle } from "@payloadcms/ui"
import { useEffect } from "react"

/**
 * Gives the page's own title (the `h1` in the header) these words.
 *
 * Payload's `DocumentTitleProvider` is the parent of this component, so on the first render its
 * effect runs after ours and writes "[Untitled]" again. The value is then the same as before and
 * nothing renders a second time. The title is therefore set in a timeout, after all effects of
 * this commit, and again whenever Payload changes it (for example after a save).
 * Renders a hidden marker so the stylesheet can tell which screens use it.
 */
export function SetDocumentTitle({ title, marker }: { title: string; marker: string }) {
  const { title: current, setDocumentTitle } = useDocumentTitle()

  useEffect(() => {
    if (!title || current === title) return
    const timer = setTimeout(() => setDocumentTitle?.(title), 0)
    return () => clearTimeout(timer)
  }, [title, current, setDocumentTitle])

  return <span hidden data-title-marker={marker} />
}

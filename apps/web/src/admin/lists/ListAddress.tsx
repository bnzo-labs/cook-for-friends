"use client"

import { useSearchParams } from "next/navigation"
import { useEffect } from "react"

/**
 * Keeps the address equal to what the list shows. Payload wraps every list in its own query
 * provider, which adds `limit` and `depth` to the address and puts back values that are gone,
 * such as `class` after the panel closes. Reading the search params makes this run again after
 * Payload's change.
 *
 * On the first load Payload changes the address before Next listens to it, which empties
 * `history.state`. Next ignores Back to such an entry: the address changes, the page doesn't.
 * The microtask runs after Next has started listening, so writing the address again restores it.
 * Renders nothing.
 */
export function ListAddress({ href }: { href: string }) {
  const search = useSearchParams().toString()
  useEffect(() => {
    let current = true
    queueMicrotask(() => {
      if (!current) return
      const shown = window.location.pathname + window.location.search
      if (shown !== href || window.history.state === null) window.history.replaceState(null, "", href)
    })
    return () => {
      current = false
    }
  }, [href, search])
  return null
}

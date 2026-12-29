"use client"

import { useSearchParams } from "next/navigation"
import { useEffect } from "react"

/**
 * Keeps the address equal to what the list shows. Payload wraps every list in its own query
 * provider, which adds `limit` and `depth` to the address and puts back values that are gone,
 * such as `class` after the panel closes. Reading the search params makes this run again after
 * Payload's change. Renders nothing.
 */
export function ListAddress({ href }: { href: string }) {
  const search = useSearchParams().toString()
  useEffect(() => {
    if (window.location.pathname + window.location.search !== href) {
      window.history.replaceState(null, "", href)
    }
  }, [href, search])
  return null
}

"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef } from "react"

import { hasAnyWhere, statusChoice } from "../lists/native-rules"

/** `count` is `null` when it could not be read: the tab shows no number rather than a wrong 0. */
type FilterPill = { value: string; label: string; count: number | null }

type Props = {
  pills: FilterPill[]
  field: string
  allLabel: string
  allCount: number | null
  /** Accessible name of the group. */
  label: string
}

/** The address as the flat record the server side reads too, so one parser (`statusChoice`) serves both. */
function recordOf(searchParams: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {}
  searchParams.forEach((v, k) => {
    out[k] = v
  })
  return out
}

/** Status filters of a native list, drawn like the tabs of Classes and Orders: plain words with their count, underline on the current one. */
export function FilterPills({ pills, field, allLabel, allCount, label }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const row = useRef<HTMLDivElement>(null)

  const record = recordOf(searchParams)
  const choice = statusChoice(record, field)
  // No filter at all is "All"; any filter that is not one status alone marks no tab.
  const currentValue: string | null = choice.kind === "value" ? choice.value : choice.kind === "all" || !hasAnyWhere(record) ? "" : null

  const setFilter = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      // Choosing a tab replaces the whole filter, including what Payload's own Filters menu wrote.
      for (const k of Array.from(params.keys())) if (k === "where" || k.startsWith("where[")) params.delete(k)
      // "All" is written out, so a list that opens on one status can tell it from "no choice yet".
      params.set(value ? `where[${field}][equals]` : `where[${field}][exists]`, value || "true")
      params.set("page", "1")
      router.push(`${pathname}?${params.toString()}`)
    },
    [router, pathname, searchParams, field],
  )

  // On a phone the row scrolls inside itself: keep the current tab in view.
  useEffect(() => {
    const box = row.current
    const el = box?.querySelector<HTMLElement>("button.is-current")
    if (!box || !el) return
    const left = el.offsetLeft - 8
    const right = el.offsetLeft + el.offsetWidth + 8
    if (left < box.scrollLeft) box.scrollLeft = Math.max(0, left)
    else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth
  }, [currentValue])

  const all: FilterPill[] = [{ value: "", label: allLabel, count: allCount }, ...pills]
  return (
    <div ref={row} className="cff-listhead__filters" role="group" aria-label={label}>
      {all.map((p) => (
        <button
          key={p.value || "all"}
          type="button"
          onClick={() => setFilter(p.value)}
          className={currentValue === p.value ? "is-current" : undefined}
          aria-pressed={currentValue === p.value}
        >
          {p.label}
          {p.count === null ? null : (
            <>
              {" "}
              <span>{p.count}</span>
            </>
          )}
        </button>
      ))}
    </div>
  )
}

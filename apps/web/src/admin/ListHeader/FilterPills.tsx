"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback } from "react"

type FilterPill = { value: string; label: string; count: number }

type Props = {
  pills: FilterPill[]
  field: string
  allLabel: string
  allCount: number
  /** Accessible name of the group. */
  label: string
}

/** Status filters of a native list, drawn like the tabs of Classes and Orders: plain words with their count, underline on the current one. */
export function FilterPills({ pills, field, allLabel, allCount, label }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const equalsKey = `where[${field}][equals]`
  const existsKey = `where[${field}][exists]`
  const currentValue = searchParams.get(equalsKey) ?? ""

  const setFilter = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      params.delete(equalsKey)
      params.delete(existsKey)
      // "All" is written out, so a list that opens on one status can tell it from "no choice yet".
      params.set(value ? equalsKey : existsKey, value || "true")
      params.set("page", "1")
      router.push(`${pathname}?${params.toString()}`)
    },
    [router, pathname, searchParams, equalsKey, existsKey],
  )

  const all = [{ value: "", label: allLabel, count: allCount }, ...pills]
  return (
    <div className="cff-listhead__filters" role="group" aria-label={label}>
      {all.map((p) => (
        <button
          key={p.value || "all"}
          type="button"
          onClick={() => setFilter(p.value)}
          className={currentValue === p.value ? "is-current" : undefined}
          aria-pressed={currentValue === p.value}
        >
          {p.label} <span>{p.count}</span>
        </button>
      ))}
    </div>
  )
}

"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback } from "react"

type FilterPill = { value: string; label: string }

type Props = {
  pills: FilterPill[]
  field: string
  allLabel: string
  /** Accessible name of the group. */
  label: string
}

/** Status filters of a native list, drawn like the filters of Classes and Orders (plain words, underline on the current one). */
export function FilterPills({ pills, field, allLabel, label }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const currentValue = searchParams.get(`where[${field}][equals]`) ?? ""

  const setFilter = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      if (value) {
        params.set(`where[${field}][equals]`, value)
      } else {
        params.delete(`where[${field}][equals]`)
      }
      params.set("page", "1")
      router.push(`${pathname}?${params.toString()}`)
    },
    [router, pathname, searchParams, field],
  )

  const all = [{ value: "", label: allLabel }, ...pills]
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
          {p.label}
        </button>
      ))}
    </div>
  )
}

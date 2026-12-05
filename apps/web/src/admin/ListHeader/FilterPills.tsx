"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback } from "react"

type FilterPill = { value: string; label: string }

type Props = {
  pills: FilterPill[]
  field: string
  allLabel: string
}

export function FilterPills({ pills, field, allLabel }: Props) {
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

  return (
    <div className="cff-filter-pills" role="group" aria-label="Filtrar por estado">
      <button
        type="button"
        onClick={() => setFilter("")}
        className={`cff-filter-pill${currentValue === "" ? " cff-filter-pill--active" : ""}`}
        aria-pressed={currentValue === ""}
      >
        {allLabel}
      </button>
      {pills.map((p) => (
        <button
          key={p.value}
          type="button"
          onClick={() => setFilter(p.value)}
          className={`cff-filter-pill${currentValue === p.value ? " cff-filter-pill--active" : ""}`}
          aria-pressed={currentValue === p.value}
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}

"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import type { ReactNode } from "react"

export function AddLink({ admin, children }: { admin: string; children: ReactNode }) {
  const path = usePathname()
  const search = useSearchParams()
  const list = ["sessions", "orders", "customers", "waitlist-entries"].some(slug => path === `${admin}/collections/${slug}`)
  const query = new URLSearchParams({ add: "1" })
  for (const key of list ? ["filter", "page"] : path === admin ? ["week"] : []) {
    const value = search.get(key)
    if (value) query.set(key, value)
  }
  return <Link className="cff-add" aria-current={search.get("add") === "1" ? "true" : undefined} href={`${list ? path : admin}?${query}`} prefetch={false}>{children}</Link>
}

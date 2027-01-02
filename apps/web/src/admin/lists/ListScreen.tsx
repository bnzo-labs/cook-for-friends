import { AddPanel } from "../add-class/AddPanel"
import type { Ready } from "./list-context"
import Link from "next/link"
import type { ReactNode } from "react"

import "./lists.css"
import { ListAddress } from "./ListAddress"
import type { Paging } from "./list-params"

export type FilterLink = { key: string; label: string; count: number; href: string }

type Props = {
  adding?: Ready
  /** The address of exactly what is shown: filter, page and open class. */
  address: string
  title: string
  /** The one main button of the screen, at the right of the title. */
  action?: ReactNode
  filtersLabel: string
  filters: FilterLink[]
  current: string
  note?: string
  /** A failed load. Shown instead of the list, never as an empty list. */
  error?: string
  /** The sentence for an empty filter. */
  empty: string
  hasRows: boolean
  /** The table and the phone cards. */
  body: ReactNode
  paging: Paging | null
  pageHref: (page: number) => string
  pageWords: { range: string; label: string; prev: string; next: string }
  /** The open class. Its column appears at the right. */
  panel: ReactNode
  panelLabel: string
}

/**
 * The layout every list shares: one title, filters as links with their count, the rows,
 * paging, and the class panel at the right when a class is open. Orders and Customers reuse it.
 */
export function ListScreen(p: Props) {
  const open = !!p.adding || p.panel !== null
  const address = p.adding ? p.address + (p.address.includes("?") ? "&" : "?") + "add=1" : p.address
  return (
    <main className={`cff-view cff-home cff-list${open ? " has-panel" : ""}`}>
      <ListAddress href={address} />
      <div className="cff-home__main cff-list__main">
        {p.action ? (
          <div className="cff-titlebar">
            <h1>{p.title}</h1>
            {p.action}
          </div>
        ) : (
          <h1>{p.title}</h1>
        )}
        {p.error ? (
          <p role="alert" className="cff-error">{p.error}</p>
        ) : (
          <>
            {p.filters.length > 1 ? (
              <nav className="cff-filters" aria-label={p.filtersLabel}>
                {p.filters.map((f) => (
                  <Link key={f.key} href={f.href} aria-current={f.key === p.current ? "true" : undefined} prefetch={false} scroll={false}>
                    {f.label} <span>{f.count}</span>
                  </Link>
                ))}
              </nav>
            ) : null}
            {p.note ? <p className="cff-note">{p.note}</p> : null}
            {p.hasRows ? p.body : <p className="cff-empty" role="status">{p.empty}</p>}
            {p.paging && p.paging.pages > 1 ? (
              <nav className="cff-pager" aria-label={p.pageWords.label}>
                {p.paging.page > 1 ? (
                  <Link className="cff-btn" href={p.pageHref(p.paging.page - 1)} rel="prev" prefetch={false} scroll={false}>{p.pageWords.prev}</Link>
                ) : null}
                <span className="cff-soft">{p.pageWords.range}</span>
                {p.paging.page < p.paging.pages ? (
                  <Link className="cff-btn" href={p.pageHref(p.paging.page + 1)} rel="next" prefetch={false} scroll={false}>{p.pageWords.next}</Link>
                ) : null}
              </nav>
            ) : null}
          </>
        )}
      </div>
      {open ? (
        <aside className="cff-home__side" aria-label={p.panelLabel}>
          {p.adding ? <AddPanel req={p.adding.req} lang={p.adding.lang} closeHref={p.address} /> : p.panel}
        </aside>
      ) : null}
    </main>
  )
}

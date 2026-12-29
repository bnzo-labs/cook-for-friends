import Link from "next/link"
import type { ReactNode } from "react"

export type Column<T> = {
  key: string
  header: string
  /** Pixels. The last column takes what is left. */
  width?: number
  align?: "end"
  /** Hidden when the list is narrow: "roomy" under 960px of list width, "wide" under 720px. */
  tier?: "roomy" | "wide"
  cell: (row: T) => ReactNode
}

/** What a row becomes on a phone: a title, a status, one or two lines and an optional action. */
export type CardModel = { title: ReactNode; right?: ReactNode; line: ReactNode; lineRight?: ReactNode; action?: ReactNode }

type Props<T> = {
  caption: string
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  /** Where the row opens. The row link is a real link, so the keyboard works. */
  hrefOf: (row: T) => string
  /** The record the row opens. */
  idOf: (row: T) => number
  /** What the record is, for `data-<kind>-id`. Classes by default. */
  kind?: string
  isOpen: (row: T) => boolean
  card: (row: T) => CardModel
}

/** A link that fills its whole row. Put it in the first cell. */
export function RowLink({ href, id, kind = "class", open, children }: { href: string; id: number; kind?: string; open: boolean; children: ReactNode }) {
  return (
    <Link href={href} className="cff-rowlink" {...{ [`data-${kind}-id`]: id }} aria-current={open ? "true" : undefined} prefetch={false} scroll={false}>
      {children}
    </Link>
  )
}

/** The table for wide screens and the cards for phones. CSS shows one of them. */
export function DataTable<T>({ caption, rows, columns, rowKey, hrefOf, idOf, kind, isOpen, card }: Props<T>) {
  return (
    <>
      <table className="cff-table">
        <caption className="cff-vh">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`${c.align === "end" ? "is-end" : ""}${c.tier ? ` is-${c.tier}` : ""}`} style={c.width ? { width: c.width } : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className={isOpen(r) ? "is-open" : undefined}>
              {columns.map((c, i) => (
                <td key={c.key} className={`${c.align === "end" ? "is-end" : ""}${c.tier ? ` is-${c.tier}` : ""}`}>
                  {i === 0 ? <RowLink href={hrefOf(r)} id={idOf(r)} kind={kind} open={isOpen(r)}>{c.cell(r)}</RowLink> : c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="cff-cards" aria-label={caption}>
        {rows.map((r) => {
          const m = card(r)
          return (
            <li key={rowKey(r)} className={isOpen(r) ? "is-open" : undefined}>
              <RowLink href={hrefOf(r)} id={idOf(r)} kind={kind} open={isOpen(r)}>{m.title}</RowLink>
              {m.right ? <span className="cff-cards__r1">{m.right}</span> : null}
              <span className="cff-cards__l2">{m.line}</span>
              {m.lineRight ? <span className="cff-cards__r2">{m.lineRight}</span> : null}
              {m.action ? <span className="cff-cards__act">{m.action}</span> : null}
            </li>
          )
        })}
      </ul>
    </>
  )
}

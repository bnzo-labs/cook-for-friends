import Link from "next/link"
import type { ReactNode } from "react"
import type { DefaultServerCellComponentProps } from "payload"

type LinkProps = Pick<DefaultServerCellComponentProps, "link" | "linkURL" | "collectionSlug" | "rowData" | "payload">

/**
 * Payload hands `link` only to the cell of the first column, and a custom cell replaces the one that
 * holds the link. Every custom cell wraps what it shows in this, so a column moved to the front still
 * opens the record. Without `link` (any other column) the content is returned as it is.
 */
export function withRowLink(content: ReactNode, { link, linkURL, collectionSlug, rowData, payload }: LinkProps): ReactNode {
  if (!link) return content
  const admin = payload?.config?.routes?.admin ?? "/admin"
  const id = (rowData as { id?: string | number } | undefined)?.id
  const href = linkURL ?? (id !== undefined ? `${admin}/collections/${collectionSlug}/${encodeURIComponent(String(id))}` : undefined)
  if (!href) return content
  return (
    <Link href={href} prefetch={false}>
      {content}
    </Link>
  )
}

import type { CollectionConfig, GlobalConfig } from "payload"

const DELETE_LABEL = "@/admin/forms/DeleteLabel#DeleteLabel"
const NEW_TITLE = "@/admin/forms/NewRecordTitle#NewRecordTitle"
// Same key as the import map's existing entry (`app/(payload)/admin/importMap.js`).
const LIST_HEAD = "/admin/ListHeader#ListHeader"

function withEntry(list: unknown[] | undefined, entry: string): unknown[] {
  const current = list ?? []
  return current.includes(entry) ? current : [...current, entry]
}

/**
 * Display-only settings for every collection's edit and list screens:
 * - the delete dialog gets words for its button (`DeleteLabel.tsx`), on the record and on lists
 * - a new record gets a real title ("New class") (`NewRecordTitle.tsx`)
 * - the "API" tab is hidden (Payload's own `hideAPIURL`)
 */
export function withFormChrome(collection: CollectionConfig): CollectionConfig {
  const components = collection.admin?.components
  const edit = components?.edit
  return {
    ...collection,
    admin: {
      ...collection.admin,
      hideAPIURL: true,
      components: {
        ...components,
        // One title and one main button on every list that still uses Payload's table
        // (lists with their own screen never render this slot) (`ListHeader`).
        beforeList: withEntry(components?.beforeList, LIST_HEAD) as never,
        beforeListTable: withEntry(components?.beforeListTable, DELETE_LABEL) as never,
        edit: {
          ...edit,
          beforeDocumentControls: withEntry(withEntry(edit?.beforeDocumentControls, DELETE_LABEL), NEW_TITLE) as never,
        },
      },
    },
  }
}

/** Globals only need the "API" tab hidden: they have no delete dialog and no "new" state. */
export function withHiddenApiTab(global: GlobalConfig): GlobalConfig {
  return { ...global, admin: { ...global.admin, hideAPIURL: true } }
}

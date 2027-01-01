import type { CollectionConfig } from "payload"

const COMPONENT = "@/admin/forms/DeleteLabel#DeleteLabel"

/** Adds the delete-dialog words (see `DeleteLabel.tsx`) to a collection's edit screen. Display only. */
export function withDeleteLabel(collection: CollectionConfig): CollectionConfig {
  const edit = collection.admin?.components?.edit
  const before = edit?.beforeDocumentControls ?? []
  if (before.includes(COMPONENT)) return collection
  return {
    ...collection,
    admin: {
      ...collection.admin,
      components: {
        ...collection.admin?.components,
        edit: { ...edit, beforeDocumentControls: [...before, COMPONENT] },
      },
    },
  }
}

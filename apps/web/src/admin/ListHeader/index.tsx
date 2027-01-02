import { getTranslation } from "@payloadcms/translations"
import type { BeforeListServerProps } from "payload"

import { langOf } from "../frame/strings"
import { isDrawer } from "../lists/list-context"
import { addLabel, hasLocalizedFields } from "../lists/native-rules"
import "../lists/native.css"
import { FilterPills } from "./FilterPills"

type Lang = "es" | "en"

/** Status filters of a list (shown under the title). Counts come with the next part. */
const STATUS_PILLS: Record<string, { value: string; label: { es: string; en: string } }[]> = {
  courses: [
    { value: "draft", label: { es: "Borrador", en: "Draft" } },
    { value: "published", label: { es: "Publicado", en: "Published" } },
    { value: "archived", label: { es: "Archivado", en: "Archived" } },
  ],
}

const ALL_LABEL: { es: string; en: string } = { es: "Todos", en: "All" }
const FILTERS_LABEL: { es: string; en: string } = { es: "Filtrar por estado", en: "Filter by status" }

/**
 * The head of every list that still uses Payload's own table (`beforeList`): one title, and at most
 * one main button that names the thing ("Add course"). Payload's own title and "Create New" are
 * hidden by `native.css` while this is on the page. In a drawer (picking a record from a form)
 * Payload's own head stays.
 */
export async function ListHeader({ collectionSlug, collectionConfig, hasCreatePermission, newDocumentURL, i18n }: BeforeListServerProps) {
  if (await isDrawer()) return null
  const lang: Lang = langOf(i18n?.language)
  const plural = getTranslation(collectionConfig.labels.plural, i18n)
  const singular = getTranslation(collectionConfig.labels.singular, i18n)
  const pills = STATUS_PILLS[collectionSlug]
  const translated = hasLocalizedFields(collectionConfig.fields)

  return (
    <header className="cff-listhead" data-translated={translated ? "true" : "false"}>
      <div className="cff-titlebar">
        <h1>{plural}</h1>
        {hasCreatePermission && newDocumentURL ? (
          <a href={newDocumentURL} className="cff-add">
            {addLabel(lang, singular)}
          </a>
        ) : null}
      </div>
      {pills ? (
        <FilterPills
          field="status"
          label={FILTERS_LABEL[lang]}
          allLabel={ALL_LABEL[lang]}
          pills={pills.map((p) => ({ value: p.value, label: p.label[lang] }))}
        />
      ) : null}
    </header>
  )
}

export default ListHeader

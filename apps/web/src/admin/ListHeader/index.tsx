import { getTranslation } from "@payloadcms/translations"
import { redirect } from "next/navigation"
import type { BeforeListServerProps, Where } from "payload"

import { langOf } from "../frame/strings"
import { isDrawer } from "../lists/list-context"
import { addLabel, DEFAULT_STATUS, hasAnyWhere, hasLocalizedFields, queryWithStatus } from "../lists/native-rules"
import "../lists/native.css"
import { FilterPills } from "./FilterPills"

type Lang = "es" | "en"

/** Status filters of a list (shown under the title), each with how many records it holds. */
const STATUS_PILLS: Record<string, { value: string; label: { es: string; en: string } }[]> = {
  courses: [
    { value: "draft", label: { es: "Borrador", en: "Draft" } },
    { value: "published", label: { es: "Publicado", en: "Published" } },
    { value: "archived", label: { es: "Archivado", en: "Archived" } },
  ],
  comments: [
    { value: "pending", label: { es: "En espera", en: "Waiting" } },
    { value: "approved", label: { es: "Aprobados", en: "Approved" } },
    { value: "rejected", label: { es: "Rechazados", en: "Rejected" } },
  ],
}

const ALL_LABEL: { es: string; en: string } = { es: "Todos", en: "All" }
const FILTERS_LABEL: { es: string; en: string } = { es: "Filtrar por estado", en: "Filter by status" }

type Counted = { all: number; by: Record<string, number> }

/** How many records each status holds, as the signed-in person may see them. A failed count shows 0, never an error page. */
async function countByStatus(
  payload: BeforeListServerProps["payload"],
  user: BeforeListServerProps["user"],
  collection: string,
  values: string[],
): Promise<Counted> {
  const one = async (where?: Where): Promise<number> => {
    try {
      const r = await payload.count({ collection: collection as never, where, user, overrideAccess: false })
      return r.totalDocs
    } catch (e) {
      console.error("list.count.failed", e instanceof Error ? e.name : "unknown")
      return 0
    }
  }
  const [all, ...each] = await Promise.all([one(), ...values.map((v) => one({ status: { equals: v } }))])
  return { all: all ?? 0, by: Object.fromEntries(values.map((v, i) => [v, each[i] ?? 0])) }
}

/**
 * The head of every list that still uses Payload's own table (`beforeList`): one title, and at most
 * one main button that names the thing ("Add course"). Payload's own title and "Create New" are
 * hidden by `native.css` while this is on the page. In a drawer (picking a record from a form)
 * Payload's own head stays.
 */
export async function ListHeader({ collectionSlug, collectionConfig, hasCreatePermission, newDocumentURL, i18n, payload, user, searchParams }: BeforeListServerProps) {
  if (await isDrawer()) return null
  // A list that waits for a person opens on what waits (Comments: the waiting ones), unless a filter is already chosen.
  const opensOn = DEFAULT_STATUS[collectionSlug]
  if (opensOn && !hasAnyWhere(searchParams)) {
    redirect(`${payload.config.routes.admin || "/admin"}/collections/${collectionSlug}?${queryWithStatus(searchParams, "status", opensOn)}`)
  }
  const lang: Lang = langOf(i18n?.language)
  const plural = getTranslation(collectionConfig.labels.plural, i18n)
  const singular = getTranslation(collectionConfig.labels.singular, i18n)
  const pills = STATUS_PILLS[collectionSlug]
  const translated = hasLocalizedFields(collectionConfig.fields)
  const counts = pills
    ? await countByStatus(payload, user, collectionSlug, pills.map((p) => p.value))
    : null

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
      {pills && counts ? (
        <FilterPills
          field="status"
          label={FILTERS_LABEL[lang]}
          allLabel={ALL_LABEL[lang]}
          allCount={counts.all}
          pills={pills.map((p) => ({ value: p.value, label: p.label[lang], count: counts.by[p.value] ?? 0 }))}
        />
      ) : null}
    </header>
  )
}

export default ListHeader

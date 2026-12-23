import type { BeforeListServerProps } from "payload"

import { FilterPills } from "./FilterPills"

type Lang = "es" | "en"

const COLLECTION_META: Record<
  string,
  {
    titles: { es: string; en: string }
    newLabel: { es: string; en: string }
    statusPills: { value: string; label: { es: string; en: string } }[]
  }
> = {
  courses: {
    titles: { es: "Cursos", en: "Courses" },
    newLabel: { es: "+ Nuevo curso", en: "+ New course" },
    statusPills: [
      { value: "draft", label: { es: "Borrador", en: "Draft" } },
      { value: "published", label: { es: "Publicado", en: "Published" } },
      { value: "archived", label: { es: "Archivado", en: "Archived" } },
    ],
  },
  sessions: {
    titles: { es: "Sesiones", en: "Sessions" },
    newLabel: { es: "+ Nueva sesión", en: "+ New session" },
    statusPills: [
      { value: "scheduled", label: { es: "Programada", en: "Scheduled" } },
      { value: "cancelled", label: { es: "Cancelada", en: "Cancelled" } },
      { value: "completed", label: { es: "Completada", en: "Completed" } },
    ],
  },
  orders: {
    titles: { es: "Pedidos", en: "Orders" },
    newLabel: { es: "+ Nuevo pedido", en: "+ New order" },
    statusPills: [
      { value: "pending", label: { es: "Pendiente", en: "Pending" } },
      { value: "paid", label: { es: "Pagado", en: "Paid" } },
      { value: "refunded", label: { es: "Reembolsado", en: "Refunded" } },
      { value: "partially_refunded", label: { es: "Parcial", en: "Partial refund" } },
      { value: "cancelled", label: { es: "Cancelado", en: "Cancelled" } },
    ],
  },
}

const ALL_LABEL: { es: string; en: string } = { es: "Todos", en: "All" }

export async function ListHeader({ collectionSlug, data, hasCreatePermission, newDocumentURL, i18n }: BeforeListServerProps) {
  const lang: Lang = i18n?.language === "en" ? "en" : "es"
  const meta = COLLECTION_META[collectionSlug]
  if (!meta) return null

  const totalDocs = (data as { totalDocs?: number })?.totalDocs ?? 0

  const totalLabel = lang === "es" ? `${totalDocs} en total` : `${totalDocs} total`

  return (
    <header className="cff-list-header">
      <div className="cff-list-header__top">
        <div className="cff-list-header__title-row">
          <h1 className="cff-list-header__title">{meta.titles[lang]}</h1>
          <span className="cff-list-header__count">{totalLabel}</span>
        </div>
        {hasCreatePermission && (
          <a href={newDocumentURL} className="btn btn--style-primary btn--size-medium cff-list-header__cta">
            {meta.newLabel[lang]}
          </a>
        )}
      </div>
      <FilterPills
        field="status"
        allLabel={ALL_LABEL[lang]}
        pills={meta.statusPills.map((p) => ({ value: p.value, label: p.label[lang] }))}
      />
    </header>
  )
}

export default ListHeader

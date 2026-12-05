import type { AfterListServerProps } from "payload"

type Lang = "es" | "en"

const COPY: Record<string, { es: string; en: string }> = {
  courses: { es: "Todavía no hay cursos.", en: "No courses yet." },
  sessions: { es: "Todavía no hay sesiones.", en: "No sessions yet." },
  orders: { es: "Todavía no hay pedidos.", en: "No orders yet." },
  enrollments: { es: "Todavía no hay inscripciones.", en: "No enrollments yet." },
  customers: { es: "Todavía no hay clientes.", en: "No customers yet." },
  "discount-codes": { es: "Todavía no hay códigos de descuento.", en: "No discount codes yet." },
  "waitlist-entries": { es: "Todavía no hay inscripciones en lista de espera.", en: "No waitlist entries yet." },
  comments: { es: "Todavía no hay comentarios.", en: "No comments yet." },
  certificates: { es: "Todavía no hay certificados.", en: "No certificates yet." },
  entitlements: { es: "Todavía no hay accesos.", en: "No entitlements yet." },
  lessons: { es: "Todavía no hay lecciones.", en: "No lessons yet." },
  materials: { es: "Todavía no hay materiales.", en: "No materials yet." },
  users: { es: "Todavía no hay miembros del equipo.", en: "No staff members yet." },
}

const HINT: { es: string; en: string } = {
  es: "Muffi te está esperando.",
  en: "Muffi is waiting for you.",
}

export function EmptyState({ collectionSlug, data, i18n }: AfterListServerProps) {
  const totalDocs = (data as { totalDocs?: number })?.totalDocs ?? 0
  if (totalDocs > 0) return null

  const lang: Lang = i18n?.language === "en" ? "en" : "es"
  const copy = COPY[collectionSlug] ?? { es: "Todavía no hay registros.", en: "No records yet." }

  return (
    <div className="cff-empty-state" role="status" aria-live="polite">
      <img
        src="/admin/muffi-sleeping.webp"
        alt="Muffi durmiendo"
        className="cff-empty-state__img"
        width={80}
        height={80}
      />
      <p className="cff-empty-state__copy">{copy[lang]}</p>
      <p className="cff-empty-state__hint">{HINT[lang]}</p>
    </div>
  )
}

export default EmptyState

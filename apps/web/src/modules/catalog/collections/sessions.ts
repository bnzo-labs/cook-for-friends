import { message } from "@/lib/validation"
import type { CollectionAfterChangeHook, CollectionConfig, PayloadRequest, Validate } from "payload"

import { isStaffOrAdmin, publishedOrStaff } from "@/modules/identity"
import { catalogGroup } from "../fields/labels"
import { validateInteger } from "../fields/money"

type RelValue = string | number | { id: string | number } | null | undefined

function relId(value: RelValue): string | number | null {
  if (value === null || value === undefined) return null
  return typeof value === "object" ? value.id : value
}

/** `sessions.course` must reference an in-person course. Exported for tests. */
export async function validateInPersonCourse(
  value: RelValue,
  { req }: { req: PayloadRequest },
): Promise<true | string> {
  const id = relId(value)
  if (id == null || id === "") return message({ req }, "Selecciona un curso", "Course required", "Cours requis")
  try {
    const course = await req.payload.findByID({
      collection: "courses",
      id,
      depth: 0,
      draft: true,
      req,
      overrideAccess: true,
    })
    if (course?.format !== "in_person") {
      return message({ req }, "El curso debe ser presencial", "Course must be in person", "Le cours doit être en personne")
    }
    return true
  } catch (err) {
    req.payload.logger.warn({ err, courseId: id }, "sessions.course validation: course lookup failed")
    return message({ req }, "Curso no encontrado", "Course not found", "Cours introuvable")
  }
}

/** `endsAt` must be after `startsAt`. */
export function validateEndsAfterStart(
  value: unknown,
  { siblingData, req }: { siblingData: { startsAt?: unknown }; req?: PayloadRequest },
): true | string {
  if (!value) return message({ req }, "Indica la hora de fin", "End time required", "Heure de fin requise")
  if (!siblingData?.startsAt) return true
  const end = new Date(String(value)).getTime()
  const start = new Date(String(siblingData.startsAt)).getTime()
  if (Number.isNaN(end)) return message({ req }, "Hora de fin no válida", "Invalid end time", "Heure de fin invalide")
  if (Number.isNaN(start)) return true
  return end > start ? true : message({ req }, "El fin debe ser posterior al inicio", "End must be after start", "La fin doit suivre le début")
}

/**
 * W4-07: a session saved as `cancelled` by a staff user queues `session-cancel` (owned by
 * scheduling: full refund + email for every seat). Queued by slug — catalog never imports
 * scheduling/commerce — with `req`, so the job row commits with the status change. Re-saving a
 * cancelled session queues it again (idempotent resume); `cancelled → scheduled` queues nothing.
 * No staff user (seed/scripts) → nothing queued: the caller must queue the job itself.
 */
export const enqueueSessionCancel: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  if (operation !== "update" || doc?.status !== "cancelled") return doc
  const user = req.user as { id?: number | string; collection?: string } | null | undefined
  if (!user || user.collection !== "users" || user.id === undefined) {
    req.payload.logger.warn({ sessionId: doc.id }, "sessions: cancelled without a staff user, session-cancel not queued")
    return doc
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (req.payload.jobs.queue as any)({ task: "session-cancel", input: { sessionId: Number(doc.id), actorId: Number(user.id) }, req })
  return doc
}

/**
 * `sessions` — in-person course dates. CONTRACT §3.1. Stored UTC; displayed
 * America/Toronto by the storefront. Index `(course, startsAt)`.
 */
/**
 * `sessions` — in-person course dates. CONTRACT §3.1. Stored UTC; displayed
 * America/Toronto by the storefront. Index `(course, startsAt)`.
 *
 * W4-22: human doc title component, cleaner labels (ES+EN), status pill cell,
 *        date cells, location fields in collapsible row.
 */
export const Sessions: CollectionConfig = {
  slug: "sessions",
  labels: {
    singular: { fr: "Séance", en: "Class", es: "Clase" },
    plural: { fr: "Séances", en: "Classes", es: "Clases" },
  },
  admin: {
    useAsTitle: "startsAt",
    defaultColumns: ["course", "startsAt", "capacity", "status"],
    group: catalogGroup,
    components: {
      // The Classes list: filters, seats and the class panel. Drawers get Payload's own list.
      views: { list: { Component: "/admin/lists/ClassesListView#ClassesListView" } },
    },
  },
  access: {
    // Public: only sessions whose course is published.
    read: publishedOrStaff({ "course.status": { equals: "published" } }),
    create: isStaffOrAdmin,
    update: isStaffOrAdmin,
    delete: isStaffOrAdmin,
  },
  indexes: [{ fields: ["course", "startsAt"] }],
  hooks: { afterChange: [enqueueSessionCancel] },
  fields: [
    /* ── Human doc title (UI-only, no DB column) ───────────────────── */
    {
      name: "sessionDocTitle",
      type: "ui",
      admin: { components: { Field: "/admin/SessionDocTitle#SessionDocTitle" } },
    },

    /* ── Core fields ──────────────────────────────────────────────── */
    {
      name: "course",
      type: "relationship",
      relationTo: "courses",
      required: true,
      label: { fr: "Cours", en: "Course", es: "Curso" },
      filterOptions: { format: { equals: "in_person" } },
      validate: ((value, { req }) => validateInPersonCourse(value as RelValue, { req })) as Validate,
    },
    {
      name: "startsAt",
      type: "date",
      required: true,
      label: { fr: "Début", en: "Start", es: "Inicio" },
      admin: {
        date: { pickerAppearance: "dayAndTime" },
        description: {
          fr: "Heure locale Montréal (UTC−5 hiver / UTC−4 été). Saisir l'heure du cours telle qu'elle apparaîtra aux participants.",
          en: "Montreal local time (UTC−5 winter / UTC−4 summer). Enter the class time as it will appear to participants.",
          es: "Hora local de Montreal (UTC−5 invierno / UTC−4 verano). Ingresá la hora tal como la verán los participantes.",
        },
        components: { Cell: "/admin/cells/DateCell#DateCell" },
      },
    },
    {
      name: "endsAt",
      type: "date",
      required: true,
      label: { fr: "Fin", en: "End", es: "Fin" },
      admin: {
        date: { pickerAppearance: "dayAndTime" },
        description: {
          fr: "Heure de fin, même fuseau horaire que le début.",
          en: "End time, same timezone as start.",
          es: "Hora de fin, mismo huso horario que el inicio.",
        },
        components: { Cell: "/admin/cells/DateCell#DateCell" },
      },
      validate: (value, opts) =>
        validateEndsAfterStart(value, opts as { siblingData: { startsAt?: unknown } }),
    },

    /* ── Capacity & status ────────────────────────────────────────── */
    {
      name: "capacity",
      type: "number",
      required: true,
      min: 1,
      label: { fr: "Capacité", en: "Capacity", es: "Plazas" },
      validate: validateInteger(1),
      admin: {
        description: {
          fr: "Nombre maximal de places disponibles. Les inscriptions sont bloquées une fois cette limite atteinte.",
          en: "Maximum seats available. Registrations stop once this limit is reached.",
          es: "Número máximo de lugares disponibles. Las inscripciones se bloquean al llegar al límite.",
        },
        components: { Cell: "/admin/cells/SeatsMiniBarCell#SeatsMiniBarCell" },
      },
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "scheduled",
      index: true,
      label: { fr: "Statut", en: "Status", es: "Estado" },
      admin: {
        description: {
          fr: "Passer à « Annulée » puis enregistrer annule toutes les places et rembourse intégralement chaque participant (courriel envoyé). Irréversible.",
          en: "Saving as \"Cancelled\" cancels every seat and fully refunds each participant (email sent). Cannot be undone.",
          es: "Guardar como «Cancelada» anula todas las plazas y reembolsa a cada participante (se envía correo). Irreversible.",
        },
        components: { Cell: "/admin/cells/StatusPillCell#StatusPillCell" },
      },
      options: [
        { value: "scheduled", label: { fr: "Planifiée",  en: "Scheduled", es: "Programada" } },
        { value: "cancelled", label: { fr: "Annulée",    en: "Cancelled", es: "Cancelada"  } },
        { value: "completed", label: { fr: "Terminée",   en: "Completed", es: "Completada" } },
      ],
    },

    /* ── Location — group displayed as compact collapsible row ────── */
    {
      name: "location",
      type: "group",
      label: { fr: "Lieu", en: "Location", es: "Lugar" },
      admin: {
        description: {
          en: "Venue details shown to participants in confirmation emails and on the course page.",
          es: "Datos del lugar que se muestran a los participantes en los correos de confirmación y en la página del curso.",
        },
      },
      fields: [
        {
          name: "name",
          type: "text",
          localized: true,
          label: { fr: "Nom du lieu", en: "Venue name", es: "Nombre del lugar" },
        },
        {
          name: "address",
          type: "text",
          label: { fr: "Adresse", en: "Address", es: "Dirección" },
        },
        {
          name: "city",
          type: "text",
          label: { fr: "Ville", en: "City", es: "Ciudad" },
        },
        {
          name: "postalCode",
          type: "text",
          label: { fr: "Code postal", en: "Postal code", es: "Código postal" },
        },
        {
          name: "mapsUrl",
          type: "text",
          label: { fr: "Lien Google Maps", en: "Google Maps link", es: "Enlace Google Maps" },
          admin: {
            description: {
              en: "Full Google Maps URL for the venue.",
              es: "URL completa de Google Maps para el lugar.",
            },
          },
        },
      ],
    },

    /* ── Optional overrides ───────────────────────────────────────── */
    {
      name: "level",
      type: "select",
      label: { fr: "Niveau (remplace celui du cours)", en: "Level (overrides course)", es: "Nivel (sobreescribe el del curso)" },
      options: [
        { value: "beginner",     label: { fr: "Débutant",      en: "Beginner",     es: "Principiante"  } },
        { value: "intermediate", label: { fr: "Intermédiaire", en: "Intermediate", es: "Intermedio"    } },
        { value: "advanced",     label: { fr: "Avancé",        en: "Advanced",     es: "Avanzado"      } },
      ],
    },
    {
      name: "notes",
      type: "textarea",
      localized: true,
      label: { fr: "Notes", en: "Notes", es: "Notas" },
      admin: {
        description: {
          en: "Internal notes for this session. Not visible to participants.",
          es: "Notas internas de esta sesión. No las ven los participantes.",
        },
      },
    },

    /* ── Participants (UI-only, no DB column — W2-09) ─────────────── */
    {
      name: "participants",
      type: "ui",
      admin: { components: { Field: "/admin/SessionAttendees#SessionAttendees" } },
    },
  ],
}

import type { CollectionAfterChangeHook, CollectionBeforeValidateHook, CollectionConfig, TextField } from "payload"

import { isStaffOrAdmin, publishedOrStaff } from "@/modules/identity"
import { catalogGroup } from "../fields/labels"
import { applyDollarMirror, dollarsField, moneyField, validateInteger } from "../fields/money"
import { seoField } from "../fields/seo"

/** Fields whose change on a published course must reach Stripe. */
const SYNC_FIELDS = ["status", "price", "title", "summary", "slug"] as const

/**
 * Enqueue `stripe-sync-course` (W2-08) when the *published* version changes
 * price/title/status. Hook exception: catalog must not import commerce, so the
 * task is queued by slug. `req` joins the save transaction; the pending marker
 * is written through the DB adapter (no hooks, so no loop) in the same one.
 */
export const enqueueStripeSync: CollectionAfterChangeHook = async ({ doc, previousDoc, req, context }) => {
  if (context?.skipStripeSync) return doc
  if (doc._status !== "published") return doc // draft-only saves never sync
  const published = previousDoc?._status === "published"
  if (published && !SYNC_FIELDS.some((k) => previousDoc?.[k] !== doc[k])) return doc

  await req.payload.db.updateOne({
    collection: "courses",
    id: doc.id,
    data: { stripeSyncStatus: "pending" },
    returning: false,
    req,
  })
  // jobs.tasks types are generated from the commerce tasks; slug string keeps catalog decoupled.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (req.payload.jobs.queue as any)({ task: "stripe-sync-course", input: { courseId: doc.id }, req })
  return doc
}

/** W4-07: the admin edits `priceDollars` (virtual); stored cents `price` are derived here. */
export const priceFromDollars: CollectionBeforeValidateHook = ({ data, originalDoc, req }) =>
  data ? applyDollarMirror(data, originalDoc, [["priceDollars", "price"]], req) : data

/** The list shows "$110.00" (or "No price") instead of the bare dollars text. Display only. */
const withPriceCell = (field: TextField): TextField => ({
  ...field,
  admin: { ...field.admin, components: { ...field.admin?.components, Cell: "/admin/cells/ValueCells#PriceCell" } },
})

/**
 * `courses` — CONTRACT §3.1. Drafts enabled. Stripe fields are written only by
 * the commerce sync job (W2-01), so they are read-only in the admin.
 *
 * W4-22: edit view reorganised into 5 unnamed tabs (no data-shape change).
 *        Stripe product/price/error fields hidden; replaced by StripeSyncBadge UI field.
 *        Labels simplified (ES + EN).
 */
export const Courses: CollectionConfig = {
  slug: "courses",
  labels: {
    singular: { fr: "Cours", en: "Course", es: "Curso" },
    plural: { fr: "Cours", en: "Courses", es: "Cursos" },
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "format", "priceDollars", "status"],
    group: catalogGroup,
    components: {
      afterList: ["/admin/EmptyState#EmptyState"],
    },
  },
  versions: { drafts: true },
  hooks: { beforeValidate: [priceFromDollars], afterChange: [enqueueStripeSync] },
  access: {
    read: publishedOrStaff({ status: { equals: "published" } }),
    create: isStaffOrAdmin,
    update: isStaffOrAdmin,
    delete: isStaffOrAdmin,
    // W4-03b (W2-11 L-8): Payload's default is any signed-in user (customers could read drafts).
    readVersions: isStaffOrAdmin,
  },
  fields: [
    /* ── Sidebar fields — rendered outside the main tabs ───────────────── */
    {
      name: "status",
      type: "select",
      enumName: "enum_courses_lifecycle_status",
      required: true,
      defaultValue: "draft",
      index: true,
      label: { fr: "Statut", en: "Status", es: "Estado" },
      options: [
        { value: "draft",     label: { fr: "Brouillon",  en: "Draft",      es: "Borrador"  } },
        { value: "published", label: { fr: "Publié",     en: "Published",  es: "Publicado" } },
        { value: "archived",  label: { fr: "Archivé",    en: "Archived",   es: "Archivado" } },
      ],
      admin: { position: "sidebar", components: { Cell: "/admin/cells/StatusPillCell#StatusPillCell" } },
    },
    /* Stripe fields — schema stays; hidden in admin; replaced by StripeSyncBadge for read-only display */
    {
      name: "stripeProductId",
      type: "text",
      index: true,
      label: { fr: "Stripe : produit", en: "Stripe product", es: "Stripe producto" },
      admin: { hidden: true, position: "sidebar" },
    },
    {
      name: "stripePriceId",
      type: "text",
      label: { fr: "Stripe : prix", en: "Stripe price", es: "Stripe precio" },
      admin: { hidden: true, position: "sidebar" },
    },
    {
      name: "stripeSyncStatus",
      type: "select",
      defaultValue: "pending",
      label: { fr: "Synchronisation Stripe", en: "Stripe sync", es: "Sincronización Stripe" },
      options: [
        { value: "pending", label: { fr: "En attente", en: "Pending",   es: "Pendiente"    } },
        { value: "synced",  label: { fr: "Synchronisé", en: "Synced",   es: "Sincronizado" } },
        { value: "error",   label: { fr: "Erreur",      en: "Error",    es: "Error"        } },
      ],
      admin: { hidden: true, position: "sidebar" },
    },
    {
      name: "stripeSyncError",
      type: "textarea",
      label: { fr: "Erreur de synchronisation Stripe", en: "Stripe sync error", es: "Error de Stripe" },
      admin: { hidden: true, position: "sidebar" },
    },
    /* Stripe sync badge — single visible sidebar widget replacing the three fields above */
    {
      name: "stripeSyncBadge",
      type: "ui",
      admin: {
        position: "sidebar",
        components: { Field: "/admin/StripeSyncBadge#StripeSyncBadge" },
      },
    },

    /* ── Main content tabs (unnamed = no data shape change) ────────────── */
    {
      type: "tabs",
      tabs: [
        /* ── Tab 1: Contenido ─────────────────────────────────────── */
        {
          label: { en: "Content", es: "Contenido" },
          fields: [
            {
              name: "title",
              type: "text",
              required: true,
              localized: true,
              label: { fr: "Titre", en: "Title", es: "Título" },
            },
            {
              name: "slug",
              type: "text",
              required: true,
              localized: true,
              unique: true,
              index: true,
              label: { fr: "URL", en: "URL", es: "URL" },
              admin: {
                description: {
                  fr: "Fin de l'adresse de la page, ex. croissants-maison",
                  en: "End of the page URL, e.g. homemade-croissants",
                  es: "Final de la URL, ej. croissants-caseros",
                },
              },
            },
            {
              name: "summary",
              type: "textarea",
              localized: true,
              label: { fr: "Résumé", en: "Summary", es: "Resumen" },
              admin: {
                description: {
                  en: "Short description shown in course cards and search results.",
                  es: "Descripción corta que aparece en las tarjetas y resultados de búsqueda.",
                },
              },
            },
            {
              name: "description",
              type: "richText",
              localized: true,
              label: { fr: "Description", en: "Description", es: "Descripción" },
            },
          ],
        },

        /* ── Tab 2: Precio y formato ──────────────────────────────── */
        {
          label: { en: "Price & format", es: "Precio y formato" },
          fields: [
            {
              name: "format",
              type: "select",
              required: true,
              label: { fr: "Format", en: "Format", es: "Formato" },
              options: [
                { value: "in_person", label: { fr: "En personne", en: "In person",  es: "Presencial" } },
                { value: "online",    label: { fr: "En ligne",    en: "Online",     es: "En línea"   } },
              ],
            },
            {
              name: "level",
              type: "select",
              label: { fr: "Niveau", en: "Level", es: "Nivel" },
              options: [
                { value: "beginner",     label: { fr: "Débutant",      en: "Beginner",     es: "Principiante"   } },
                { value: "intermediate", label: { fr: "Intermédiaire", en: "Intermediate", es: "Intermedio"     } },
                { value: "advanced",     label: { fr: "Avancé",        en: "Advanced",     es: "Avanzado"       } },
              ],
            },
            {
              name: "durationMinutes",
              type: "number",
              min: 0,
              label: { fr: "Durée (minutes)", en: "Duration (min)", es: "Duración (min)" },
              validate: validateInteger(0),
            },
            /* price (cents) — hidden stored field; priceDollars is the editable field */
            moneyField({
              name: "price",
              required: true,
              label: { fr: "Prix (taxes en sus)", en: "Price (tax-exclusive)", es: "Precio (sin impuestos)" },
              admin: { hidden: true },
            }),
            withPriceCell(
              dollarsField({
                name: "priceDollars",
                cents: "price",
                required: true,
                label: { fr: "Prix", en: "Price", es: "Precio" },
                description: {
                  fr: "En dollars canadiens. Ex. : 45 ou 45,50.",
                  en: "In Canadian dollars. E.g. 45 or 45.50.",
                  es: "En dólares canadienses. Ej.: 45 o 45,50.",
                },
              }),
            ),
            {
              name: "certificateEnabled",
              type: "checkbox",
              defaultValue: false,
              label: {
                fr: "Certificat de réussite",
                en: "Completion certificate",
                es: "Certificado de finalización",
              },
              admin: {
                description: {
                  en: "Issue a downloadable certificate when the student completes all lessons.",
                  es: "Emitir certificado descargable al completar todas las lecciones.",
                },
              },
            },
          ],
        },

        /* ── Tab 3: Medios ────────────────────────────────────────── */
        {
          label: { en: "Media", es: "Medios" },
          fields: [
            {
              name: "heroImage",
              type: "upload",
              relationTo: "media",
              label: { fr: "Image principale", en: "Hero image", es: "Imagen principal" },
              admin: {
                description: {
                  en: "Main course image shown at the top of the course page.",
                  es: "Imagen principal del curso que aparece en la parte superior.",
                },
              },
            },
            {
              name: "gallery",
              type: "upload",
              relationTo: "media",
              hasMany: true,
              label: { fr: "Galerie", en: "Gallery", es: "Galería" },
            },
          ],
        },

        /* ── Tab 4: Lecciones y materiales ────────────────────────── */
        {
          label: { en: "Lessons & materials", es: "Lecciones y materiales" },
          fields: [
            {
              name: "lessons",
              type: "relationship",
              relationTo: "lessons",
              hasMany: true,
              label: { fr: "Leçons (ordonnées)", en: "Lessons (ordered)", es: "Lecciones (en orden)" },
              admin: {
                condition: (data) => data?.format === "online",
                isSortable: true,
                description: {
                  en: "Visible only for online courses. Drag to reorder.",
                  es: "Solo para cursos en línea. Arrastra para reordenar.",
                },
              },
            },
            {
              name: "materials",
              type: "relationship",
              relationTo: "materials",
              hasMany: true,
              label: { fr: "Matériel", en: "Materials", es: "Materiales" },
              admin: {
                description: {
                  en: "Downloadable files available to enrolled students.",
                  es: "Archivos descargables disponibles para estudiantes inscritos.",
                },
              },
            },
          ],
        },

        /* ── Tab 5: SEO ───────────────────────────────────────────── */
        {
          label: { en: "SEO", es: "SEO" },
          fields: [seoField],
        },
      ],
    },
  ],
}

import type { CollectionConfig } from "payload"

import { isStaffOrAdmin } from "@/modules/identity"
import { catalogGroup } from "../fields/labels"
import { validateInteger } from "../fields/money"

/**
 * `lessons` — online course lessons. CONTRACT §3.1. No public access: lessons
 * reach customers only through learning/video module functions. Video stores
 * provider IDs only, never URLs.
 */
export const Lessons: CollectionConfig = {
  slug: "lessons",
  labels: {
    singular: { fr: "Leçon", en: "Lesson", es: "Lección" },
    plural: { fr: "Leçons", en: "Lessons", es: "Lecciones" },
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "course", "order", "isPreview"],
    group: catalogGroup,
  },
  // Each course's lessons together, in their order.
  defaultSort: ["course", "order"],
  access: {
    read: isStaffOrAdmin,
    create: isStaffOrAdmin,
    update: isStaffOrAdmin,
    delete: isStaffOrAdmin,
  },
  fields: [
    {
      name: "course",
      type: "relationship",
      relationTo: "courses",
      required: true,
      index: true,
      label: { fr: "Cours", en: "Course", es: "Curso" },
      filterOptions: { format: { equals: "online" } },
    },
    { name: "title", type: "text", required: true, localized: true, label: { fr: "Titre", en: "Title", es: "Título" } },
    {
      name: "order",
      type: "number",
      required: true,
      defaultValue: 0,
      min: 0,
      label: { fr: "Ordre", en: "Order", es: "Orden" },
      validate: validateInteger(0),
    },
    { name: "body", type: "richText", localized: true, label: { fr: "Contenu", en: "Content", es: "Contenido" } },
    {
      name: "video",
      type: "group",
      label: { fr: "Vidéo", en: "Video", es: "Video" },
      // W3-02: upload / status / preview UI (approved single-line exception).
      admin: { components: { Field: "/modules/video/admin/LessonVideoField#LessonVideoField" } },
      // W4-03b (W3-10 M-1): never written through the admin form or REST (a save with the
      // loaded values clobbered a newer upload). The video module writes it via
      // `recordLessonVideo` → `payload.db.updateOne`, which bypasses field access.
      access: { create: () => false, update: () => false },
      fields: [
        {
          name: "provider",
          type: "select",
          options: [
            { value: "mux", label: "Mux" },
            { value: "bunny", label: "Bunny Stream" },
            { value: "fake", label: "Fake (dev/test)" },
          ],
          // Internal ids of the video module: not for staff to pick as columns or filters.
          admin: { disableListColumn: true, disableListFilter: true },
        },
        { name: "assetId", type: "text", admin: { disableListColumn: true, disableListFilter: true } },
        { name: "playbackId", type: "text", admin: { disableListColumn: true, disableListFilter: true } },
        { name: "durationSec", type: "number", min: 0, validate: validateInteger(0), admin: { disableListColumn: true, disableListFilter: true } },
        // CCR-W3-1: set by the video module (direct upload + provider webhook).
        { name: "uploadId", type: "text", admin: { readOnly: true, disableListColumn: true, disableListFilter: true } },
        {
          name: "status",
          type: "select",
          defaultValue: "none",
          label: { fr: "Statut de la vidéo", en: "Video status", es: "Estado del video" },
          admin: { readOnly: true },
          options: [
            { value: "none", label: { fr: "Aucune", en: "None", es: "Ninguno" } },
            { value: "preparing", label: { fr: "En préparation", en: "Preparing", es: "En preparación" } },
            { value: "ready", label: { fr: "Prête", en: "Ready", es: "Listo" } },
            { value: "errored", label: { fr: "En erreur", en: "Errored", es: "Con error" } },
          ],
        },
      ],
    },
    { name: "materials", type: "relationship", relationTo: "materials", hasMany: true, label: { fr: "Matériel", en: "Materials", es: "Materiales" } },
    {
      name: "isPreview",
      type: "checkbox",
      defaultValue: false,
      label: { fr: "Aperçu gratuit", en: "Free preview", es: "Vista previa gratuita" },
      admin: { components: { Cell: "/admin/cells/ValueCells#YesNoCell" } },
    },
  ],
}

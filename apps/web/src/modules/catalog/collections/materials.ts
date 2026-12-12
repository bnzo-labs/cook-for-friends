import type { CollectionConfig } from "payload"

import { locales } from "@/i18n/locales"
import { isStaffOrAdmin } from "@/modules/identity"
import { catalogGroup } from "../fields/labels"
import { invalidateMaterialMediaIds } from "../server/material-media"

/**
 * `materials` — recipes and PDFs attached to courses/lessons. CONTRACT §3.1.
 * Files are served only through the signed route `/api/materials/:id`.
 */
export const Materials: CollectionConfig = {
  slug: "materials",
  labels: {
    singular: { fr: "Matériel", en: "Material", es: "Material" },
    plural: { fr: "Matériel", en: "Materials", es: "Materiales" },
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "kind", "locale"],
    group: catalogGroup,
  },
  access: {
    read: isStaffOrAdmin,
    create: isStaffOrAdmin,
    update: isStaffOrAdmin,
    delete: isStaffOrAdmin,
  },
  // Material files are hidden from public `media` reads (W3-13): refresh the id list.
  hooks: {
    afterChange: [
      ({ doc }) => {
        invalidateMaterialMediaIds()
        return doc
      },
    ],
    afterDelete: [
      ({ doc }) => {
        invalidateMaterialMediaIds()
        return doc
      },
    ],
  },
  fields: [
    { name: "title", type: "text", required: true, localized: true, label: { fr: "Titre", en: "Title", es: "Título" } },
    { name: "file", type: "upload", relationTo: "media", required: true, label: { fr: "Fichier", en: "File", es: "Archivo" } },
    {
      name: "kind",
      type: "select",
      required: true,
      defaultValue: "recipe",
      label: { fr: "Type", en: "Kind", es: "Tipo" },
      options: [
        { value: "recipe", label: { fr: "Recette", en: "Recipe", es: "Receta" } },
        { value: "pdf", label: "PDF" },
        { value: "other", label: { fr: "Autre", en: "Other", es: "Otro" } },
      ],
    },
    {
      name: "locale",
      type: "select",
      label: { fr: "Langue du fichier", en: "File language", es: "Idioma del archivo" },
      options: locales.map((l) => ({ value: l, label: l === "fr" ? "Français" : "English" })),
    },
  ],
}

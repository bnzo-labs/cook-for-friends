import type { CollectionConfig } from "payload"

import { isStaffOrAdmin, publishedOrStaff } from "@/modules/identity"
import { catalogGroup } from "../fields/labels"

/**
 * `products` — display-only catalogue (no ordering in MVP). CONTRACT §3.1.
 */
export const Products: CollectionConfig = {
  slug: "products",
  labels: {
    singular: { fr: "Produit", en: "Product" },
    plural: { fr: "Produits", en: "Products" },
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "priceDisplay", "status"],
    group: catalogGroup,
  },
  access: {
    read: publishedOrStaff({ status: { equals: "published" } }),
    create: isStaffOrAdmin,
    update: isStaffOrAdmin,
    delete: isStaffOrAdmin,
  },
  fields: [
    { name: "title", type: "text", required: true, localized: true, label: { fr: "Titre", en: "Title" } },
    { name: "slug", type: "text", required: true, localized: true, index: true },
    { name: "description", type: "textarea", localized: true, label: { fr: "Description", en: "Description" } },
    { name: "images", type: "upload", relationTo: "media", hasMany: true, label: { fr: "Images", en: "Images" } },
    {
      name: "priceDisplay",
      type: "text",
      localized: true,
      label: { fr: "Prix affiché (texte)", en: "Displayed price (text)" },
    },
    { name: "externalUrl", type: "text", label: { fr: "Lien boutique externe", en: "External shop URL" } },
    {
      name: "category",
      type: "select",
      required: true,
      defaultValue: "dessert",
      index: true,
      label: { fr: "Catégorie", en: "Category" },
      options: [
        { value: "cake", label: { fr: "Gâteau sur mesure", en: "Custom cake" } },
        { value: "dessert", label: { fr: "Dessert", en: "Dessert" } },
      ],
      admin: { position: "sidebar" },
    },
    {
      name: "tagline",
      type: "text",
      localized: true,
      label: { fr: "Notes de goût (une ligne)", en: "Taste notes (one line)" },
    },
    {
      name: "priceFrom",
      type: "number",
      min: 0,
      label: { fr: "Prix à partir de (cents)", en: "Price from (cents)" },
      admin: { description: { fr: "Utilisé pour trier et pour la boîte de desserts.", en: "Used for sorting and the dessert box." } },
    },
    {
      name: "techniqueCourse",
      type: "relationship",
      relationTo: "courses",
      label: { fr: "Cours qui enseigne cette technique", en: "Course that teaches this technique" },
      admin: { description: { fr: "Affiche « Apprenez à le faire » sur la vitrine.", en: "Shows “Learn to make this” on the storefront." } },
    },
    {
      name: "sortOrder",
      type: "number",
      defaultValue: 0,
      label: { fr: "Ordre d'affichage", en: "Display order" },
      admin: { position: "sidebar" },
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "draft",
      index: true,
      label: { fr: "Statut", en: "Status" },
      options: [
        { value: "draft", label: { fr: "Brouillon", en: "Draft" } },
        { value: "published", label: { fr: "Publié", en: "Published" } },
        { value: "archived", label: { fr: "Archivé", en: "Archived" } },
      ],
      admin: { position: "sidebar" },
    },
  ],
}

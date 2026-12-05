import type { CollectionConfig } from "payload"

import { isStaffOrAdmin, publishedOrStaff } from "@/modules/identity"
import { pageBlocks } from "../blocks"
import { catalogGroup } from "../fields/labels"
import { seoField } from "../fields/seo"

/**
 * `pages` — block-built content pages. CONTRACT §3.1. Drafts enabled so the
 * public only reads published pages (`_status`).
 */
export const Pages: CollectionConfig = {
  slug: "pages",
  labels: {
    singular: { fr: "Page", en: "Page", es: "Página" },
    plural: { fr: "Pages", en: "Pages", es: "Páginas" },
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "slug", "_status"],
    group: { fr: "Contenu", en: "Content", es: "Contenido" },
  },
  versions: { drafts: true },
  access: {
    read: publishedOrStaff({ _status: { equals: "published" } }),
    create: isStaffOrAdmin,
    update: isStaffOrAdmin,
    delete: isStaffOrAdmin,
    // W4-03b (W2-11 L-8): Payload's default is any signed-in user (customers could read drafts).
    readVersions: isStaffOrAdmin,
  },
  fields: [
    { name: "title", type: "text", required: true, localized: true, label: { fr: "Titre", en: "Title", es: "Título" } },
    { name: "slug", type: "text", required: true, localized: true, index: true },
    { name: "layout", type: "blocks", blocks: pageBlocks, label: { fr: "Mise en page", en: "Layout", es: "Diseño" } },
    seoField,
  ],
}

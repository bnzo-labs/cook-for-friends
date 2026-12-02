import type { Block } from "payload"

export const GalleryBlock: Block = {
  slug: "gallery",
  interfaceName: "GalleryBlock",
  labels: { singular: { fr: "Galerie", en: "Gallery", es: "Galería" }, plural: { fr: "Galeries", en: "Galleries", es: "Galerías" } },
  fields: [
    { name: "heading", type: "text", localized: true },
    { name: "images", type: "upload", relationTo: "media", hasMany: true },
  ],
}

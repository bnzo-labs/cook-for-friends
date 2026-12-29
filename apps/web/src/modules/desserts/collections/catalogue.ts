import { isShopEnabled } from "@/lib/shop"
import { APIError, ValidationError, type CollectionConfig, type Field } from "payload"
import { applyDollarMirror } from "@/lib/dollars"
import { isAdmin, isStaffOrAdmin } from "@/modules/identity"
import { t, group, amount } from "./common"

const access = { read: isStaffOrAdmin, create: isAdmin, update: isAdmin, delete: isAdmin }
const active: Field = {
  name: "active",
  type: "checkbox",
  defaultValue: true,
  label: t("Actif", "Active", "Activo"),
}

export const flavours: CollectionConfig = {
  slug: "dessert-flavours",
  access,
  lockDocuments: false,
  labels: { singular: t("Saveur", "Flavour", "Sabor"), plural: t("Saveurs", "Flavours", "Sabores") },
  admin: { hidden: !isShopEnabled(), group, useAsTitle: "name" },
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        const { totalDocs } = await req.payload.count({
          collection: "desserts",
          where: { "variants.flavour": { equals: id } },
          overrideAccess: true,
          req,
        })
        if (totalDocs) {
          throw new APIError(
            "Un dessert utilise cette saveur. Désactivez-la plutôt. / " +
              "A dessert uses this flavour. Turn it off instead. / " +
              "Un postre usa este sabor. Desactívalo en lugar de eliminarlo.",
            409,
            null,
            true,
          )
        }
      },
    ],
  },
  fields: [
    { name: "name", type: "text", required: true, localized: true, label: t("Nom", "Name", "Nombre") },
    active,
  ],
}

export const desserts: CollectionConfig = {
  slug: "desserts",
  access,
  lockDocuments: false,
  labels: { singular: t("Dessert", "Dessert", "Postre"), plural: group },
  admin: { hidden: !isShopEnabled(), group, useAsTitle: "title" },
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        if (!data?.variants) return data
        data.variants = data.variants.map((row: Record<string, unknown>, i: number) => {
          const old = row.id && originalDoc?.variants?.find((v: { id: string }) => v.id === row.id)
          try {
            return applyDollarMirror(row, old, [["priceDollars", "price"]])
          } catch (err) {
            if (!(err instanceof ValidationError)) throw err
            throw new ValidationError({
              errors: err.data.errors.map((e) => ({ ...e, path: "variants." + i + ".priceDollars" })),
            })
          }
        })
        return data
      },
    ],
  },
  fields: [
    { name: "title", type: "text", required: true, localized: true, label: t("Titre", "Title", "Título") },
    {
      name: "slug",
      type: "text",
      required: true,
      localized: true,
      unique: true,
      label: t("Identifiant URL", "Slug", "Ruta URL"),
    },
    {
      name: "description",
      type: "textarea",
      localized: true,
      required: true,
      label: t("Description", "Description", "Descripción"),
    },
    {
      name: "images",
      type: "upload",
      relationTo: "media",
      hasMany: true,
      label: t("Images", "Images", "Imágenes"),
    },
    {
      name: "variants",
      type: "array",
      required: true,
      minRows: 1,
      label: t("Variantes", "Variants", "Variantes"),
      fields: [
        {
          name: "flavour",
          type: "relationship",
          relationTo: "dessert-flavours",
          required: true,
          label: t("Saveur", "Flavour", "Sabor"),
        },
        { name: "size", type: "text", localized: true, label: t("Format", "Size", "Tamaño") },
        ...amount(
          "price",
          t("Prix", "Price", "Precio"),
          t("Prix en dollars.", "Price in dollars.", "Precio en dólares."),
        ),
        { ...active },
      ],
    },
    { name: "allergens", type: "textarea", localized: true, label: t("Allergènes", "Allergens", "Alérgenos") },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "draft",
      label: t("Statut", "Status", "Estado"),
      options: [
        { value: "draft", label: t("Brouillon", "Draft", "Borrador") },
        { value: "published", label: t("Publié", "Published", "Publicado") },
      ],
    },
  ],
}

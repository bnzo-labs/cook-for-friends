import type { CollectionConfig, Field } from "payload"

const amounts = new Set(["unitPrice", "deliveryFee", "taxGst", "taxQst", "total", "amount"])

function displayFields(fields: Field[]): Field[] {
  return fields.map(field => {
    if (field.type === "array" && (field.name === "lines" || field.name === "refunds")) {
      return {
        ...field,
        fields: displayFields(field.fields),
        admin: { ...field.admin, components: { Cell: "/modules/desserts/Money#ArrayCell" } },
      }
    }
    if (field.type !== "number" || !amounts.has(field.name)) return field
    return {
      ...field,
      admin: {
        ...field.admin,
        components: {
          Field: "/modules/desserts/Money#MoneyField",
          Cell: "/modules/desserts/Money#MoneyCell",
        },
      },
    }
  })
}

export function withOrderAdmin(collection: CollectionConfig): CollectionConfig {
  if (collection.slug !== "dessert-orders") return collection
  return {
    ...collection,
    defaultSort: "date",
    fields: displayFields(collection.fields),
    admin: {
      ...collection.admin,
      defaultColumns: [...(collection.admin?.defaultColumns ?? []), "lines", "deliveryFee", "taxGst", "taxQst", "refunds"],
    },
  }
}

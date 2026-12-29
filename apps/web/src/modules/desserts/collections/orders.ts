import { isShopEnabled } from "@/lib/shop"
import { sql } from "@payloadcms/db-postgres/drizzle"
import { APIError, type CollectionConfig, type Field } from "payload"
import { executorFor } from "@/lib/tx"
import { isStaffOrAdmin } from "@/modules/identity"
import { group, t } from "./common"

const fixed = { admin: { readOnly: true }, access: { update: () => false } }
function field(
  name: string,
  fr: string,
  en: string,
  es: string,
  type: "text" | "number" | "date" = "text",
  required = true,
): Extract<Field, { type: "text" | "date" | "number" }> {
  return { name, label: t(fr, en, es), type, required, ...fixed } as Extract<
    Field,
    { type: "text" | "date" | "number" }
  >
}
const reference = (name: string, label: string): Extract<Field, { type: "text" }> => ({
  name,
  type: "text",
  unique: true,
  label: t(label, label, label),
  ...fixed,
})
const option = (value: string, fr: string, en: string, es: string) => ({ value, label: t(fr, en, es) })

export const orders: CollectionConfig = {
  slug: "dessert-orders",
  labels: {
    singular: t("Commande de desserts", "Dessert order", "Pedido de postres"),
    plural: t("Commandes de desserts", "Dessert orders", "Pedidos de postres"),
  },
  admin: {
    hidden: !isShopEnabled(),
    group,
    useAsTitle: "number",
    defaultColumns: ["number", "date", "method", "window.label", "status", "total"],
  },
  access: { read: isStaffOrAdmin, create: () => false, delete: () => false, update: isStaffOrAdmin },
  hooks: {
    beforeChange: [
      async ({ data, req, originalDoc, operation }) => {
        if (operation === "update" && req.user) {
          const db = await executorFor({ req })
          const { rows } = await db.execute<{ status: string }>(
            sql`SELECT status FROM dessert_orders WHERE id = ${originalDoc.id} FOR UPDATE`,
          )
          const from = rows[0]?.status
          if (!((from === "paid" && data.status === "ready") || (from === "ready" && data.status === "completed")))
            throw new APIError("Transition interdite / Invalid transition / Transición inválida", 400)
          const current = await req.payload.findByID({
            collection: "dessert-orders",
            id: originalDoc.id,
            req,
            depth: 0,
          })
          return { ...current, status: data.status }
        }
        return data
      },
    ],
  },
  fields: [
    { ...reference("number", "N° / No."), label: t("Numéro", "Number", "Número") },
    {
      name: "status",
      type: "select",
      required: true,
      index: true,
      label: t("Statut", "Status", "Estado"),
      options: [
        option("pending", "En attente", "Pending", "Pendiente"),
        option("paid", "Payée", "Paid", "Pagado"),
        option("ready", "Prête", "Ready", "Listo"),
        option("completed", "Terminée", "Completed", "Completado"),
        option("cancelled", "Annulée", "Cancelled", "Cancelado"),
        option("refunded", "Remboursée", "Refunded", "Reembolsado"),
        option("expired", "Expirée", "Expired", "Caducado"),
      ],
    },
    { ...field("cartToken", "Panier", "Cart", "Carrito"), index: true, admin: { hidden: true } },
    {
      name: "staffRefund",
      type: "ui",
      admin: { components: { Field: "/modules/desserts/RefundField#RefundField" } },
    },
    field("reservedUntil", "Réservation jusqu’au", "Reserved until", "Reservado hasta", "date"),
    field("name", "Nom", "Name", "Nombre"),
    field("email", "Courriel", "Email", "Correo"),
    field("phone", "Téléphone", "Phone", "Teléfono"),
    {
      name: "locale",
      type: "select",
      required: true,
      label: t("Langue", "Language", "Idioma"),
      options: ["fr", "en"],
      ...fixed,
    },
    {
      name: "lines",
      type: "array",
      required: true,
      label: t("Articles", "Items", "Artículos"),
      ...fixed,
      fields: [
        field("dessertId", "Dessert", "Dessert", "Postre", "number"),
        field("variantId", "Variante", "Variant", "Variante"),
        field("name", "Nom", "Name", "Nombre"),
        field("flavour", "Saveur", "Flavour", "Sabor"),
        field("size", "Format", "Size", "Tamaño", "text", false),
        field("unitPrice", "Prix unitaire", "Unit price", "Precio unitario", "number"),
        field("quantity", "Quantité", "Quantity", "Cantidad", "number"),
      ],
    },
    {
      name: "method",
      type: "select",
      required: true,
      label: t("Mode", "Method", "Método"),
      options: [
        option("pickup", "Cueillette", "Pickup", "Recogida"),
        option("delivery", "Livraison", "Delivery", "Entrega"),
      ],
      ...fixed,
    },
    { ...field("date", "Date", "Date", "Fecha"), index: true },
    {
      name: "window",
      type: "group",
      label: t("Créneau", "Window", "Franja"),
      ...fixed,
      fields: [
        field("key", "Clé", "Key", "Clave"),
        field("label", "Nom", "Name", "Nombre"),
        field("start", "Début", "Start", "Inicio"),
        field("end", "Fin", "End", "Fin"),
      ],
    },
    field("pickupAddress", "Lieu de cueillette", "Pickup location", "Lugar de recogida", "text", false),
    field("address", "Adresse de livraison", "Delivery address", "Dirección de entrega", "text", false),
    field("postalCode", "Code postal", "Postal code", "Código postal", "text", false),
    field("deliveryFee", "Livraison", "Delivery fee", "Entrega", "number"),
    field("taxGst", "TPS", "GST", "Impuesto federal (GST)", "number"),
    field("taxQst", "TVQ", "QST", "Impuesto provincial (QST)", "number"),
    field("total", "Total", "Total", "Total", "number"),
    reference("stripeCheckoutSessionId", "Stripe Checkout"),
    reference("stripePaymentIntentId", "Stripe PaymentIntent"),
    reference("stripeInvoiceId", "Stripe Invoice"),
    field("invoicePdfUrl", "Facture PDF", "Invoice PDF", "Factura PDF", "text", false),
    {
      name: "refunds",
      type: "array",
      label: t("Remboursements", "Refunds", "Reembolsos"),
      ...fixed,
      fields: [
        field("stripeRefundId", "Remboursement Stripe", "Stripe refund", "Reembolso Stripe"),
        field("amount", "Montant", "Amount", "Importe", "number"),
        field("reason", "Motif", "Reason", "Motivo", "text", false),
        field("date", "Date", "Date", "Fecha", "date"),
      ],
    },
  ],
}

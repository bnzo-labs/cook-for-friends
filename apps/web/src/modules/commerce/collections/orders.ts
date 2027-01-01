import type { CollectionConfig } from "payload"

import { locales } from "@/i18n/locales"
import { denyAll, ownsDocument } from "@/modules/identity"
import { salesGroup } from "../labels"
import { moneyField, validateInteger } from "../money"

/**
 * `orders` — created by the Stripe webhook only. CONTRACT §3.4.
 * `stripeCheckoutSessionId` UNIQUE (webhook idempotency, DISCOVERY R6).
 * Access §3.7: customer reads own; staff and admins read only.
 */
export const Orders: CollectionConfig = {
  slug: "orders",
  labels: {
    singular: { fr: "Commande", en: "Order", es: "Pedido" },
    plural: { fr: "Commandes", en: "Orders", es: "Pedidos" },
  },
  admin: {
    useAsTitle: "number",
    defaultColumns: ["number", "email", "status", "total", "paidAt"],
    group: salesGroup,
    components: {
      views: { list: { Component: "/admin/lists/OrdersListView#OrdersListView" } },
    },
  },
  access: {
    read: ownsDocument("customer"),
    create: denyAll,
    update: denyAll,
    delete: denyAll,
  },
  fields: [
    {
      name: "number",
      admin: { readOnly: true },
      type: "text",
      required: true,
      unique: true,
      index: true,
      label: { fr: "Numéro", en: "Number", es: "Número" },
    },
    { admin: { readOnly: true }, name: "customer", type: "relationship", relationTo: "customers", index: true, label: { fr: "Client (acheteur)", en: "Customer (buyer)", es: "Cliente (comprador)" } },
    { admin: { readOnly: true }, name: "email", type: "email", required: true, index: true, label: { fr: "Courriel", en: "Email", es: "Correo" } },
    {
      name: "locale",
      admin: { readOnly: true },
      type: "select",
      required: true,
      defaultValue: "fr",
      label: { fr: "Langue", en: "Language", es: "Idioma" },
      options: locales.map((l) => ({ value: l, label: l === "fr" ? { es: "Francés", en: "French", fr: "Français" } : { es: "Inglés", en: "English", fr: "Anglais" } })),
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "pending",
      index: true,
      label: { fr: "Statut", en: "Status", es: "Estado" },
      options: [
        { value: "pending",            label: { fr: "En attente",                en: "Pending",            es: "Pendiente"       } },
        { value: "paid",               label: { fr: "Payée",                     en: "Paid",               es: "Pagado"          } },
        { value: "refunded",           label: { fr: "Remboursée",                en: "Refunded",           es: "Reembolsado"     } },
        { value: "partially_refunded", label: { fr: "Partiellement remboursée",  en: "Partially refunded", es: "Remb. parcial"   } },
        { value: "cancelled",          label: { fr: "Annulée",                   en: "Cancelled",          es: "Cancelado"       } },
      ],
      admin: { readOnly: true, components: { Cell: "/admin/cells/StatusPillCell#StatusPillCell" } },
    },
    {
      name: "currency",
      admin: { readOnly: true },
      type: "select",
      required: true,
      defaultValue: "cad",
      label: { fr: "Devise", en: "Currency", es: "Moneda" },
      options: [{ value: "cad", label: { es: "CAD", en: "CAD", fr: "CAD" } }],
    },
    {
      name: "items",
      admin: { readOnly: true },
      type: "array",
      minRows: 1,
      label: { fr: "Articles", en: "Items", es: "Artículos" },
      labels: {
        singular: { es: "Artículo", en: "Item", fr: "Article" },
        plural: { es: "Artículos", en: "Items", fr: "Articles" },
      },
      fields: [
        { admin: { readOnly: true }, name: "course", type: "relationship", relationTo: "courses", required: true, label: { fr: "Cours", en: "Course", es: "Curso" } },
        { admin: { readOnly: true }, name: "session", type: "relationship", relationTo: "sessions", label: { fr: "Séance", en: "Session", es: "Sesión" } },
        {
          name: "quantity",
          admin: { readOnly: true },
          type: "number",
          required: true,
          defaultValue: 1,
          min: 1,
          label: { fr: "Quantité (places)", en: "Quantity (seats)", es: "Cantidad (plazas)" },
          validate: validateInteger(1),
        },
        moneyField({ name: "unitAmount", required: true, label: { fr: "Prix unitaire", en: "Unit amount", es: "Precio unitario" } }),
        { admin: { readOnly: true }, name: "description", type: "text", label: { fr: "Description", en: "Description", es: "Descripción" } },
      ],
    },
    moneyField({ name: "subtotal", required: true, defaultValue: 0, label: { fr: "Sous-total", en: "Subtotal", es: "Subtotal" } }),
    moneyField({ name: "discountTotal", required: true, defaultValue: 0, label: { fr: "Rabais", en: "Discount", es: "Descuento" } }),
    moneyField({ name: "taxGst", required: true, defaultValue: 0, label: { fr: "TPS", en: "GST", es: "GST" } }),
    moneyField({ name: "taxQst", required: true, defaultValue: 0, label: { fr: "TVQ", en: "QST", es: "QST" } }),
    moneyField({ name: "total", required: true, defaultValue: 0, label: { fr: "Total", en: "Total", es: "Total" } }),
    { admin: { readOnly: true, placeholder: "—" }, name: "invoicePdfUrl", type: "text", label: { fr: "Lien du reçu (PDF)", en: "Receipt link (PDF)", es: "Enlace al recibo (PDF)" } },
    { admin: { readOnly: true, placeholder: "—" }, name: "promotionCode", type: "text", label: { fr: "Code promo utilisé", en: "Promotion code", es: "Código promocional" } },
    { name: "paidAt", type: "date", label: { fr: "Payée le", en: "Paid at", es: "Fecha de pago" }, admin: { readOnly: true, components: { Cell: "/admin/cells/DateCell#DateCell" } } },
    {
      name: "refunds",
      admin: { readOnly: true },
      type: "array",
      label: { fr: "Remboursements", en: "Refunds", es: "Reembolsos" },
      labels: {
        singular: { es: "Reembolso", en: "Refund", fr: "Remboursement" },
        plural: { es: "Reembolsos", en: "Refunds", fr: "Remboursements" },
      },
      fields: [
        { admin: { readOnly: true }, name: "stripeRefundId", type: "text", required: true, label: { fr: "Stripe : remboursement", en: "Stripe refund", es: "Reembolso de Stripe" } },
        moneyField({ name: "amount", required: true, label: { fr: "Montant", en: "Amount", es: "Importe" } }),
        { admin: { readOnly: true }, name: "reason", type: "text", label: { fr: "Motif", en: "Reason", es: "Motivo" } },
        { admin: { readOnly: true }, name: "at", type: "date", required: true, label: { fr: "Date", en: "Date", es: "Fecha" } },
        {
          name: "enrollment",
          admin: { readOnly: true },
          type: "relationship",
          relationTo: "enrollments",
          label: { fr: "Place (inscription)", en: "Seat (enrollment)", es: "Plaza (inscripción)" },
        },
      ],
    },
    // Stripe ids come last, under one heading: they are for support, not for the daily read.
    // A layout field only: nothing is stored under it, so no data or schema changes.
    {
      type: "collapsible",
      label: { fr: "Stripe", en: "Stripe", es: "Stripe" },
      admin: { initCollapsed: false, readOnly: true },
      fields: [
        { admin: { readOnly: true }, name: "stripeCheckoutSessionId", type: "text", unique: true, index: true, label: { fr: "Stripe : session de paiement", en: "Stripe Checkout session", es: "Sesión de pago de Stripe" } },
        { admin: { readOnly: true, placeholder: "—" }, name: "stripePaymentIntentId", type: "text", index: true, label: { fr: "Stripe : paiement", en: "Stripe payment intent", es: "Intención de pago de Stripe" } },
        { admin: { readOnly: true, placeholder: "—" }, name: "stripeInvoiceId", type: "text", label: { fr: "Stripe : facture", en: "Stripe invoice", es: "Factura de Stripe" } },
      ],
    },
  ],
}

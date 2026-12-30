import { message, type ValidationContext } from "@/lib/validation"
import { revalidatePath } from "next/cache"
import { checkTaxChange } from "./taxes"
import type { GlobalConfig } from "payload"

import { allowAll, isAdmin } from "@/modules/identity"
import { settingsGroup } from "../fields/labels"
import { validateInteger } from "../fields/money"

/** Validates `reminderOffsetsHours`: positive integers. Exported for tests. */
export function validateReminderOffsets(value: unknown, ctx: ValidationContext = {}): true | string {
  if (value === null || value === undefined) return true
  if (!Array.isArray(value)) return message(ctx, "Se requiere una lista de horas", "List of hours required", "Liste d'heures requise")
  const ok = value.every((h) => typeof h === "number" && Number.isInteger(h) && h > 0)
  return ok ? true : message(ctx, "Las horas deben ser enteros positivos", "Hours must be integers > 0", "Heures entières > 0")
}

/** Validates `maxSeatsPerPurchase`: integer 1..10. Exported for tests. */
export function validateMaxSeats(value: unknown, ctx: ValidationContext = {}): true | string {
  const base = validateInteger(1)(value, ctx)
  if (base !== true) return base
  if (typeof value === "number" && value > 10) return message(ctx, "Debe ser ≤ 10", "Must be ≤ 10", "Doit être ≤ 10")
  return true
}

/** `site-settings` — CONTRACT §3.1. Late-bound decisions D3, D9, D10. */
export const SiteSettings: GlobalConfig = {
  slug: "site-settings",
  label: { fr: "Réglages du site", en: "Site settings", es: "Configuración del sitio" },
  admin: { group: settingsGroup },
  access: {
    read: allowAll,
    update: isAdmin,
  },
  hooks: {
    beforeChange: [async ({ data, originalDoc, req }) => {
      await checkTaxChange(originalDoc?.chargeTaxes, data.chargeTaxes, req.i18n.language)
      return data
    }],
    afterChange: [({ doc, previousDoc }) => {
      if (!!doc.chargeTaxes !== !!previousDoc?.chargeTaxes) {
        // Include route groups so the layout tag covers the list and every detail page.
        revalidatePath("/(frontend)/[locale]/(site)/courses", "layout")
      }
    }],
  },
  fields: [
    {
      name: "chargeTaxes",
      type: "checkbox",
      defaultValue: false,
      label: { fr: "Percevoir les taxes (TPS/TVQ)", en: "Charge taxes (GST/QST)", es: "Cobrar impuestos (GST/QST)" },
      admin: { description: {
        fr: "Pour les cours et les desserts. Activez seulement après inscription à la TPS et à la TVQ.",
        en: "Applies to classes and desserts. Enable only after registering for both GST and QST.",
        es: "Se aplica a cursos y postres. Actívalo solo después de registrarte para el GST y el QST.",
      } },
    },
    { name: "communityUrl", type: "text", label: { fr: "Lien communauté", en: "Community link" } },
    {
      name: "maxSeatsPerPurchase",
      type: "number",
      required: true,
      defaultValue: 4,
      min: 1,
      max: 10,
      label: { fr: "Places max. par achat", en: "Max seats per purchase" },
      admin: { description: { fr: "Max. places par achat (1–10)", en: "Max. seats per purchase (1–10)" } },
      validate: validateMaxSeats,
    },
    {
      name: "holdMinutes",
      type: "number",
      required: true,
      defaultValue: 15,
      min: 1,
      label: { fr: "Durée de réservation (min)", en: "Seat hold (minutes)" },
      validate: validateInteger(1),
    },
    {
      name: "waitlistNotifyCount",
      type: "number",
      required: true,
      defaultValue: 3,
      min: 1,
      label: { fr: "Personnes notifiées (liste d'attente)", en: "Waitlist notify count" },
      validate: validateInteger(1),
    },
    {
      name: "reminderOffsetsHours",
      type: "number",
      hasMany: true,
      defaultValue: [48, 24],
      label: { fr: "Rappels (heures avant)", en: "Reminders (hours before)" },
      validate: validateReminderOffsets,
    },
    { name: "contactEmail", type: "email", label: { fr: "Courriel de contact", en: "Contact email" } },
    {
      name: "legal",
      type: "group",
      label: { fr: "Pages légales", en: "Legal pages" },
      fields: [
        { name: "termsPage", type: "relationship", relationTo: "pages" },
        { name: "privacyPage", type: "relationship", relationTo: "pages" },
        { name: "cancellationPage", type: "relationship", relationTo: "pages" },
      ],
    },
  ],
}

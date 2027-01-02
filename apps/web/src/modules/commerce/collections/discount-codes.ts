import { message, type ValidationContext } from "@/lib/validation"
import type { CollectionAfterChangeHook, CollectionBeforeValidateHook, CollectionConfig, Validate } from "payload"

import { isAdmin, isStaffOrAdmin } from "@/modules/identity"
import { salesGroup } from "../labels"
import { applyDollarMirror, dollarsField, validateInteger } from "../money"
import { discountNeedsSync } from "../sync/mapping"

/**
 * `discount-codes` — synced one-way to Stripe Coupons/Promotion Codes (W2).
 * CONTRACT §3.4. `value` = percent (1–100) or amount in cents depending on `kind`.
 */
export function validateDiscountValue(
  value: unknown,
  ctx: ValidationContext & { siblingData: { kind?: unknown } },
): true | string {
  const base = validateInteger(0)(value, ctx)
  if (base !== true) return base
  if (ctx.siblingData?.kind === "percent" && typeof value === "number" && (value < 1 || value > 100)) {
    return message(ctx, "El porcentaje debe estar entre 1 y 100", "Percent must be 1–100", "Pourcentage entre 1 et 100")
  }
  return true
}

/** Queue `stripe-sync-discount` (W2-08) when Stripe-relevant fields change. */
export const enqueueDiscountSync: CollectionAfterChangeHook = async ({ doc, previousDoc, req, context, operation }) => {
  if (context?.skipStripeSync) return doc
  if (!discountNeedsSync(operation === "create" ? null : previousDoc, doc)) return doc
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (req.payload.jobs.queue as any)({ task: "stripe-sync-discount", input: { discountCodeId: doc.id }, req })
  return doc
}

const isAmount = (sibling: { kind?: unknown }) => sibling?.kind === "amount"
const isPercent = (sibling: { kind?: unknown }) => sibling?.kind === "percent"

/**
 * W4-07: staff type `percentValue` (percent) or `amountDollars` (amount, in dollars); both are
 * virtual. The stored `value` (percent, or cents) is derived here; an API write of `value`
 * alone still works. Mirror values equal to the stored value never override it.
 */
export const valueFromDollars: CollectionBeforeValidateHook = ({ data, originalDoc, req }) => {
  if (!data) return data
  const kind = data.kind ?? originalDoc?.kind
  const { amountDollars, percentValue, ...rest } = data
  if (kind === "amount") return applyDollarMirror({ ...rest, amountDollars }, originalDoc, [["amountDollars", "value"]], req)
  if (kind === "percent" && typeof percentValue === "number" && percentValue !== originalDoc?.value) return { ...rest, value: percentValue }
  return rest
}

export const DiscountCodes: CollectionConfig = {
  slug: "discount-codes",
  labels: {
    singular: { fr: "Code promo", en: "Discount code", es: "Código de descuento" },
    plural: { fr: "Codes promo", en: "Discount codes", es: "Códigos de descuento" },
  },
  admin: {
    useAsTitle: "code",
    defaultColumns: ["code", "kind", "value", "active", "expiresAt"],
    group: salesGroup,
  },
  hooks: { beforeValidate: [valueFromDollars], afterChange: [enqueueDiscountSync] },
  access: {
    read: isStaffOrAdmin,
    create: isStaffOrAdmin,
    update: isStaffOrAdmin,
    delete: isAdmin,
  },
  fields: [
    { name: "code", type: "text", required: true, unique: true, index: true, label: { fr: "Code", en: "Code", es: "Código" } },
    {
      name: "kind",
      type: "select",
      required: true,
      label: { fr: "Type", en: "Kind", es: "Tipo" },
      options: [
        { value: "percent", label: { fr: "Pourcentage", en: "Percent", es: "Porcentaje" } },
        { value: "amount", label: { fr: "Montant ($)", en: "Amount ($)", es: "Monto ($)" } },
      ],
    },
    {
      // Stored value: percent (1–100) or amount in cents. Never typed directly in the admin:
      // staff use `percentValue` or `amountDollars` (virtual) below; filled in `beforeValidate`.
      // Not conditional (an admin.condition would make the column nullable).
      name: "value",
      type: "number",
      required: true,
      min: 0,
      label: { fr: "Rabais", en: "Discount", es: "Descuento" },
      // `hidden` keeps it off the form; the list still shows it as "10%" or "$110.00".
      admin: { hidden: true, components: { Cell: "/admin/cells/ValueCells#DiscountValueCell" } },
      validate: ((v, { siblingData, req }) =>
        validateDiscountValue(v, { required: true, req, siblingData: siblingData as { kind?: unknown } })) as Validate,
    },
    {
      name: "percentValue",
      type: "number",
      virtual: true,
      min: 1,
      max: 100,
      label: { fr: "Pourcentage", en: "Percent", es: "Porcentaje" },
      admin: { description: { fr: "De 1 à 100", en: "From 1 to 100", es: "De 1 a 100" }, condition: (_data, sibling) => isPercent(sibling ?? {}) },
      hooks: {
        afterRead: [({ siblingData }) => (isPercent(siblingData ?? {}) && typeof siblingData?.value === "number" ? siblingData.value : null)],
      },
    },
    dollarsField({
      name: "amountDollars",
      cents: "value",
      required: true,
      when: isAmount,
      label: { fr: "Montant en dollars", en: "Amount in dollars", es: "Monto en dólares" },
      description: { fr: "Rabais en dollars canadiens. Ex. : 5 ou 12,50", en: "Discount in Canadian dollars. E.g. 5 or 12.50", es: "Descuento en dólares canadienses. Ej.: 5 o 12,50" },
    }),
    {
      name: "maxRedemptions",
      type: "number",
      min: 1,
      label: { fr: "Nombre d’utilisations max.", en: "Max redemptions", es: "Usos máximos" },
      admin: { description: { fr: "Vide = illimité", en: "Empty = unlimited", es: "Vacío = ilimitado" } },
      validate: validateInteger(1),
    },
    {
      name: "expiresAt",
      type: "date",
      label: { fr: "Expire le", en: "Expires at", es: "Vence el" },
      admin: { components: { Cell: "/admin/cells/ValueCells#ExpiryCell" } },
    },
    {
      name: "appliesTo",
      type: "relationship",
      relationTo: "courses",
      hasMany: true,
      label: { fr: "Cours visés", en: "Applies to courses", es: "Aplica a cursos" },
      admin: { description: { fr: "Vide = tous les cours", en: "Empty = every course", es: "Vacío = todos los cursos" } },
    },
    {
      name: "active",
      type: "checkbox",
      defaultValue: true,
      label: { fr: "Actif", en: "Active", es: "Activo" },
      admin: { components: { Cell: "/admin/cells/ValueCells#YesNoCell" } },
    },
    {
      name: "stripeCouponId",
      type: "text",
      label: { fr: "Stripe : coupon", en: "Stripe coupon", es: "Stripe: cupón" },
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "stripePromotionCodeId",
      type: "text",
      label: { fr: "Stripe : code promotionnel", en: "Stripe promotion code", es: "Stripe: código promocional" },
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "personalFor",
      type: "relationship",
      relationTo: "customers",
      label: { fr: "Réservé au client", en: "Personal for", es: "Reservado para cliente" },
      admin: { description: { fr: "Crédit personnel (usage unique)", en: "Personal credit (single use)", es: "Crédito personal (un solo uso)" } },
    },
  ],
}

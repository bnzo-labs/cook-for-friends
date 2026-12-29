import { isShopEnabled } from "@/lib/shop"
import { settingsGroup } from "@/lib/settings-group"
import { notificationEmail } from "../notification-email"
import { ValidationError, type Field, type GlobalConfig } from "payload"
import { applyDollarMirror } from "@/lib/dollars"
import { isAdmin, isStaffOrAdmin } from "@/modules/identity"
import { amount, t } from "./common"

const weekdays = [
  t("Dimanche", "Sunday", "Domingo"),
  t("Lundi", "Monday", "Lunes"),
  t("Mardi", "Tuesday", "Martes"),
  t("Mercredi", "Wednesday", "Miércoles"),
  t("Jeudi", "Thursday", "Jueves"),
  t("Vendredi", "Friday", "Viernes"),
  t("Samedi", "Saturday", "Sábado"),
].map((label, i) => ({ label, value: String(i) }))

export function defaults(method: "pickup" | "delivery", locale: string) {
  const en = locale === "en"
  return method === "pickup"
    ? [{ key: "pickup", label: en ? "Pickup" : "Cueillette", start: "10:00", end: "17:00" }]
    : [
        { key: "morning", label: en ? "Morning" : "Matin", start: "09:00", end: "12:00" },
        { key: "afternoon", label: en ? "Afternoon" : "Après-midi", start: "13:00", end: "17:00" },
      ]
}

function schedule(method: "delivery" | "pickup"): Field[] {
  const delivery = method === "delivery"
  return [
    {
      name: method + "Days",
      type: "select",
      hasMany: true,
      options: weekdays,
      defaultValue: ["4", "5", "6", "0"],
      label: delivery
        ? t("Jours de livraison", "Delivery days", "Días de entrega")
        : t("Jours de cueillette", "Pickup days", "Días de recogida"),
      admin: {
        description: t(
          "Choisissez les jours offerts chaque semaine.",
          "Choose the days offered each week.",
          "Elige los días disponibles cada semana.",
        ),
      },
    },
    {
      name: method + "Windows",
      type: "array",
      required: true,
      minRows: 1,
      label: delivery
        ? t("Heures de livraison", "Delivery windows", "Franjas de entrega")
        : t("Heures de cueillette", "Pickup windows", "Franjas de recogida"),
      admin: {
        description: t(
          "Heure de Montréal, format HH:MM, sans chevauchement.",
          "Use Montréal time, HH:MM, without overlaps.",
          "Usa la hora de Montreal, HH:MM, sin solapamientos.",
        ),
      },
      defaultValue: ({ locale }) => defaults(method, locale ?? "fr"),
      fields: [
        {
          name: "key",
          type: "text",
          required: true,
          label: t("Clé unique", "Unique key", "Clave única"),
          admin: {
            description: t(
              "Choisissez une clé unique. Ne la modifiez plus après la première commande.",
              "Choose a unique key. Keep it unchanged after the first order.",
              "Elige una clave única. No la cambies después del primer pedido.",
            ),
          },
        },
        {
          name: "label",
          type: "text",
          required: true,
          // Keep the non-null column and allow untranslated empty strings.
          validate: () => true as const,
          hooks: { beforeChange: [({ value, previousValue }) => value === undefined ? previousValue ?? "" : value ?? ""] },
          localized: true,
          label: t("Nom", "Label", "Nombre"),
          admin: {
            description: t(
              "Nom que verront les clients, par exemple Matin.",
              "Name customers will see, such as Morning.",
              "Nombre que verán los clientes, por ejemplo Mañana.",
            ),
          },
        },
        {
          name: "start",
          type: "text",
          required: true,
          label: t("Début", "Start", "Inicio"),
          admin: {
            description: t(
              "Heure de début, par exemple 09:00.",
              "Start time, for example 09:00.",
              "Hora de inicio, por ejemplo 09:00.",
            ),
          },
        },
        {
          name: "end",
          type: "text",
          required: true,
          label: t("Fin", "End", "Fin"),
          admin: {
            description: t(
              "Heure de fin, par exemple 17:00.",
              "End time, for example 17:00.",
              "Hora de fin, por ejemplo 17:00.",
            ),
          },
        },
      ],
    },
  ]
}

export function checkWindows(path: string, rows: ReturnType<typeof defaults>) {
  const errors: { path: string; message: string }[] = []
  rows.forEach(({ key, start, end }, i) => {
    const fail = (field: string, message: string) =>
      errors.push({ path: [path, i, field].join("."), message })
    const prior = rows.slice(0, i)
    if (prior.some((row) => row.key === key)) fail("key", "Clé en double / Duplicate key / Clave duplicada")
    const time = /^([01]\d|2[0-3]):[0-5]\d$/
    for (const [field, value] of Object.entries({ start, end })) {
      if (!time.test(value)) fail(field, "Heure invalide / Invalid time / Hora no válida (HH:MM)")
    }
    if (end <= start)
      fail("end", "Fin après le début / End must follow start / El fin debe ser posterior al inicio")
    else if (prior.some((row) => start < row.end && row.start < end))
      fail("start", "Créneaux superposés / Overlapping windows / Franjas superpuestas")
  })
  return errors
}

export function validateInteger(max: number, optional: boolean) {
  return (value: unknown) =>
    (optional && value == null) ||
    (Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= max) ||
    `Entier de 0 à ${max} / Enter a whole number from 0 to ${max} / Introduce un entero de 0 a ${max}`
}

function integer(
  name: string,
  defaultValue: number,
  max: number,
  label: ReturnType<typeof t>,
  description: ReturnType<typeof t>,
): Field {
  const optional = name === "ordersPerWindow"
  return {
    name,
    type: "number",
    label,
    defaultValue,
    required: !optional,
    min: 0,
    max,
    admin: { description },
    validate: validateInteger(max, optional),
  }
}

export function checkDays(path: string, days: unknown, open: boolean) {
  if (days == null || (Array.isArray(days) && !days.length)) {
    return open
      ? [{ path, message: "Choisissez un jour / Choose at least one day / Elige al menos un día" }]
      : []
  }
  if (!Array.isArray(days) || days.some((day) => !weekdays.some((option) => option.value === day))) {
    return [{ path, message: "Jour invalide / Invalid weekday / Día no válido" }]
  }
  return []
}

type SettingsInput = Partial<import("@/payload-types").DessertSetting>

export function prepareSettings(data: SettingsInput, originalDoc?: SettingsInput) {
  const merged = { ...originalDoc, ...data }
  const errors = (["deliveryWindows", "pickupWindows"] as const).flatMap((path) =>
    checkWindows(path, merged[path] ?? []),
  )
  for (const path of ["deliveryDays", "pickupDays"] as const) {
    // Payload applies defaults to omitted fields on the first save.
    if (path in merged || originalDoc?.id)
      errors.push(...checkDays(path, merged[path], !!merged.orderingOpen))
  }
  if (errors.length) throw new ValidationError({ errors })
  return applyDollarMirror(data, originalDoc, [
    ["deliveryFeeDollars", "deliveryFee"],
    ["minimumOrderDollars", "minimumOrder"],
  ])
}

export const settings: GlobalConfig = {
  slug: "dessert-settings",
  label: t("Réglages des desserts", "Dessert settings", "Ajustes de postres"),
  admin: { hidden: !isShopEnabled(), group: settingsGroup },
  access: { read: isStaffOrAdmin, update: isAdmin },
  hooks: {
    beforeValidate: [
      async ({ data, originalDoc, req }) => {
        const current = { ...originalDoc, ...data }
        if (current.orderingOpen && !notificationEmail(current.notifyEmail)) {
          const site = await req.payload.findGlobal({ slug: "site-settings", req, depth: 0 })
          if (!notificationEmail(null, site.contactEmail)) {
            const lang = req.i18n.language
            const message = t(
              "Ajoutez un courriel de notification ou définissez le courriel de contact du site.",
              "Enter a notification email or set the contact email in Site settings.",
              "Añade un correo de aviso o configura el correo de contacto del sitio.",
            )[lang === "es" || lang === "en" ? lang : "fr"]
            throw new ValidationError({ errors: [{ path: "notifyEmail", message }] })
          }
        }
        return prepareSettings(data ?? {}, originalDoc)
      },
    ],
  },
  fields: [
    {
      name: "settingsWarnings",
      type: "ui",
      admin: { components: { Field: "/modules/desserts/SettingsWarnings#SettingsWarnings" } },
    },
    {
      type: "tabs",
      tabs: [
        {
          label: t("Commandes", "Orders", "Pedidos"),
          fields: [
            {
              name: "orderingOpen",
              type: "checkbox",
              defaultValue: false,
              label: t("Commandes ouvertes", "Ordering open", "Pedidos abiertos"),
              admin: {
                description: t(
                  "Activez après vérification des réglages.",
                  "Enable after reviewing settings.",
                  "Activa después de revisar los ajustes.",
                ),
              },
            },
            {
              name: "notifyEmail",
              type: "email",
              label: t("Courriel de notification", "Notification email", "Correo de aviso"),
              admin: { description: t(
                "Si vide, le courriel de contact du site est utilisé. Les commandes exigent au moins une des deux adresses.",
                "Leave blank to use the site contact email. Orders require at least one of the two addresses.",
                "Si se deja vacío, se usa el correo de contacto del sitio. Los pedidos requieren al menos una de las dos direcciones.",
              ) },
            },
            ...amount(
              "minimumOrder",
              t("Commande minimale", "Minimum order", "Pedido mínimo"),
              t("Montant en dollars avant frais.", "Dollars before fees.", "Dólares antes de gastos."),
              0,
            ),
            integer(
              "noticeHours",
              48,
              8760,
              t("Préavis", "Notice", "Antelación"),
              t(
                "Heures avant le début du créneau.",
                "Hours before the window starts.",
                "Horas antes del inicio de la franja.",
              ),
            ),
            integer(
              "ordersPerWindow",
              10,
              1000,
              t("Commandes par créneau", "Orders per window", "Pedidos por franja"),
              t(
                "Laissez vide pour un nombre illimité.",
                "Leave blank for no limit.",
                "Deja en blanco para no limitar.",
              ),
            ),
            integer(
              "horizonDays",
              30,
              365,
              t("Horizon de réservation", "Booking horizon", "Plazo de reserva"),
              t(
                "Jours à partir d’aujourd’hui, dernier jour inclus.",
                "Days from today, including the final day.",
                "Días desde hoy, último día incluido.",
              ),
            ),
            {
              name: "closedDates",
              type: "text",
              hasMany: true,
              label: t("Fermetures", "Closed dates", "Fechas de cierre"),
              admin: {
                description: t(
                  "Dates sans service, AAAA-MM-JJ.",
                  "Dates without service, YYYY-MM-DD.",
                  "Fechas sin servicio, AAAA-MM-DD.",
                ),
              },
              validate: (values) =>
                !values ||
                values.every(
                  (v) =>
                    /^\d{4}-\d\d-\d\d$/.test(v) &&
                    Number.isFinite(Date.parse(v)) &&
                    new Date(v).toISOString().startsWith(v),
                ) ||
                "Date invalide / Invalid date / Fecha no válida (YYYY-MM-DD)",
            },
            integer(
              "refundNoticeHours",
              48,
              8760,
              t("Annulation", "Cancellation", "Cancelación"),
              t(
                "Heures requises pour un remboursement complet, sinon aucun.",
                "Hours required for a full refund, otherwise none.",
                "Horas para el reembolso total, después no hay reembolso.",
              ),
            ),
          ],
        },
        {
          label: t("Cueillette", "Pickup", "Recogida"),
          fields: [
            {
              name: "pickupAddress",
              type: "text",
              localized: true,
              required: true,
              validate: () => true as const,
              hooks: { beforeChange: [({ value, previousValue }) => value === undefined ? previousValue ?? "" : value ?? ""] },
              defaultValue: ({ locale }) => (locale === "en" ? "Address to be confirmed" : "Adresse à confirmer"),
              label: t("Adresse de cueillette", "Pickup address", "Dirección de recogida"),
              admin: {
                description: t(
                  "Lieu de remise des commandes.",
                  "Where customers collect orders.",
                  "Lugar de recogida de pedidos.",
                ),
              },
            },
            ...schedule("pickup"),
          ],
        },
        {
          label: t("Livraison", "Delivery", "Entrega"),
          fields: [
            ...schedule("delivery"),
            {
              name: "deliveryArea",
              type: "text",
              hasMany: true,
              defaultValue: ["H"],
              label: t("Zone de livraison", "Delivery area", "Zona de entrega"),
              admin: {
                description: t(
                  "Ajoutez chaque préfixe postal accepté.",
                  "Add each accepted postal prefix.",
                  "Añade cada prefijo postal aceptado.",
                ),
              },
            },
            ...amount(
              "deliveryFee",
              t("Frais de livraison", "Delivery fee", "Coste de entrega"),
              t("Dollars par livraison.", "Dollars per delivery.", "Dólares por entrega."),
              1000,
            ),
            {
              name: "showHours",
              type: "checkbox",
              defaultValue: false,
              label: t("Afficher les heures", "Show hours", "Mostrar horas"),
              admin: {
                description: t(
                  "Ajoute les heures au nom du créneau.",
                  "Show times alongside window names.",
                  "Muestra las horas junto al nombre de la franja.",
                ),
              },
            },
          ],
        },
        {
          label: t("Taxes", "Taxes", "Impuestos"),
          fields: [
            ...["dessertTaxCategory", "deliveryTaxCategory"].map((name): Field => ({
              name,
              type: "text",
              label:
                name === "dessertTaxCategory"
                  ? t("Catégorie fiscale des desserts", "Dessert tax category", "Categoría fiscal de postres")
                  : t("Catégorie fiscale de livraison", "Delivery tax category", "Categoría fiscal de entrega"),
              admin: {
                description: t(
                  "Laissez vide jusqu’à confirmation.",
                  "Leave blank until confirmed.",
                  "Deja en blanco hasta confirmar.",
                ),
              },
            })),
          ],
        },
      ],
    },
  ],
}

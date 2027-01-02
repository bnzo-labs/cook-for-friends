import { isShopEnabled } from "@/lib/shop"
import { settingsGroup } from "@/lib/settings-group"
import type { CollectionConfig, GlobalConfig, NumberFieldSingleValidation } from "payload"
import { denyAll, isAdmin, isStaffOrAdmin } from "@/modules/identity"
import fr from "@/i18n/messages/fr.json"
import en from "@/i18n/messages/en.json"

const label = (fr: string, en: string, es: string) => ({ fr, en, es })
const fixed = { access: { update: () => false }, admin: { readOnly: true } }
const group = label("Devis", "Quotes", "Presupuestos")
export const photoPrefix = "cake-request-photos"
export const photos: CollectionConfig = {
  slug: "cake-request-photos",
  lockDocuments: false,
  labels: {
    singular: label("Photo de gâteau", "Cake photo", "Foto de pastel"),
    plural: label("Photos de gâteaux", "Cake photos", "Fotos de pasteles"),
  },
  admin: { hidden: !isShopEnabled(), group, useAsTitle: "filename" },
  access: { read: isStaffOrAdmin, create: denyAll, update: denyAll, delete: isAdmin },
  upload: {
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
    modifyResponseHeaders: ({ headers }) => {
      headers.set("Cache-Control", "private, no-store")
      return headers
    },
  },
  fields: [],
}
export const requests: CollectionConfig = {
  slug: "cake-requests",
  // Avoid lock-table foreign keys that Payload drops twice during rollback.
  lockDocuments: false,
  labels: {
    singular: label("Demande de gâteau", "Cake request", "Solicitud de pastel"),
    plural: label("Demandes de gâteaux", "Cake requests", "Solicitudes de pasteles"),
  },
  admin: { hidden: !isShopEnabled(), group, useAsTitle: "name", defaultColumns: ["name", "eventDate", "guests", "status"] },
  access: { read: isStaffOrAdmin, create: denyAll, update: isStaffOrAdmin, delete: isAdmin },
  fields: [
    { ...fixed, name: "name", type: "text", required: true, label: label("Nom", "Name", "Nombre") },
    { ...fixed, name: "phone", type: "text", required: true, label: label("Téléphone", "Phone", "Teléfono") },
    { ...fixed, name: "email", type: "email", required: true, label: label("Courriel", "Email", "Correo") },
    {
      ...fixed,
      name: "eventType",
      type: "text",
      required: true,
      label: label("Événement", "Event type", "Tipo de evento"),
    },
    {
      ...fixed,
      name: "eventTypeOther",
      type: "text",
      label: label("Autre événement", "Other event", "Otro evento"),
    },
    {
      ...fixed,
      name: "eventDate",
      type: "text",
      required: true,
      label: label("Date de l’événement", "Event date", "Fecha del evento"),
    },
    {
      ...fixed,
      name: "guests",
      type: "number",
      min: 1,
      required: true,
      label: label("Personnes", "Guests", "Personas"),
    },
    {
      ...fixed,
      name: "idea",
      type: "textarea",
      maxLength: 3000,
      required: true,
      label: label("Idée", "Idea", "Idea"),
    },
    {
      ...fixed,
      name: "photos",
      type: "upload",
      relationTo: "cake-request-photos",
      hasMany: true,
      label: label("Photos", "Photos", "Fotos"),
    },
    {
      ...fixed,
      name: "locale",
      type: "select",
      required: true,
      label: label("Langue", "Language", "Idioma"),
      options: [
        { value: "fr", label: label("Français", "French", "Francés") },
        { value: "en", label: label("Anglais", "English", "Inglés") },
      ],
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "new",
      label: label("Statut", "Status", "Estado"),
      admin: { components: { Cell: "/admin/cells/StatusPillCell#StatusPillCell" } },
      options: [
        { value: "new", label: label("Nouvelle", "New", "Nueva") },
        { value: "quoted", label: label("Devis envoyé", "Quoted", "Cotizada") },
        { value: "won", label: label("Acceptée", "Won", "Aceptada") },
        { value: "lost", label: label("Refusée", "Lost", "Rechazada") },
      ],
    },
    {
      name: "internalNotes",
      type: "textarea",
      label: label("Notes internes", "Internal notes", "Notas internas"),
    },
    ...["ownerSent", "customerSent"].map((name) => ({
      name,
      type: "checkbox" as const,
      hidden: true,
      access: { update: () => false },
      label:
        name === "ownerSent"
          ? label("Avis envoyé", "Owner notified", "Aviso enviado")
          : label("Confirmation envoyée", "Customer notified", "Confirmación enviada"),
    })),
  ],
  hooks: {
    afterDelete: [
      async ({ doc, req }) => {
        for (const photo of doc.photos ?? [])
          await req.payload.delete({
            collection: "cake-request-photos",
            id: typeof photo === "object" ? photo.id : photo,
            req,
          })
      },
    ],
  },
}
const copy = (locale: unknown) => (locale === "en" ? en.quotes : fr.quotes)
const integer =
  (max: number): NumberFieldSingleValidation =>
  (value, { req }) => {
    if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max) return true
    const lang = req.i18n.language
    if (lang === "es") return "Ingresa un número entero entre 0 y " + max
    if (lang === "en") return "Enter a whole number between 0 and " + max
    return "Saisissez un nombre entier entre 0 et " + max
  }
const help = (fr: string, en: string, es: string) => ({ description: label(fr, en, es) })
export const settings: GlobalConfig = {
  slug: "cake-form-settings",
  label: label("Formulaire de gâteau", "Cake form", "Formulario de pasteles"),
  admin: { hidden: !isShopEnabled(), group: settingsGroup },
  access: { read: isStaffOrAdmin, update: isAdmin },
  fields: [
    {
      name: "enabled",
      admin: help(
        "Désactivé, le formulaire est fermé aux clients.",
        "When off, the form is closed to customers.",
        "Si está desactivado, el formulario queda cerrado al público.",
      ),
      type: "checkbox",
      defaultValue: false,
      label: label("Activé", "Enabled", "Activo"),
    },
    {
      name: "notifyEmail",
      admin: help(
        "Laissez vide pour utiliser le courriel de contact du site.",
        "Leave blank to use the site contact email.",
        "Deja en blanco para usar el correo de contacto del sitio.",
      ),
      type: "email",
      label: label("Courriel de notification", "Notification email", "Correo de avisos"),
    },
    {
      name: "eventTypes",
      admin: help(
        "Ajoutez les choix proposés aux clients.",
        "Add the choices customers can select.",
        "Añade las opciones que pueden elegir los clientes.",
      ),
      type: "array",
      required: true,
      minRows: 1,
      label: label("Types d’événements", "Event types", "Tipos de evento"),
      defaultValue: ({ locale }) =>
        Object.entries(copy(locale).events).map(([key, label]) => ({ key, label })),
      fields: [
        {
          name: "key",
          admin: help(
            "Gardez cette clé unique et stable. La clé « other » demande des précisions au client.",
            "Keep this key unique and stable. The key “other” asks customers for details.",
            "Usa una clave única y estable. La clave «other» pide detalles al cliente.",
          ),
          type: "text",
          maxLength: 200,
          required: true,
          label: label("Clé", "Key", "Clave"),
        },
        {
          name: "label",
          admin: help(
            "Nom affiché dans la langue du client.",
            "Name shown in the customer’s language.",
            "Nombre que se muestra en el idioma del cliente.",
          ),
          type: "text",
          localized: true,
          required: true,
          label: label("Libellé", "Label", "Etiqueta"),
        },
      ],
    },
    {
      name: "minNoticeDays",
      admin: help(
        "Jours requis avant l’événement, selon l’heure de Montréal.",
        "Days required before the event, using Montréal time.",
        "Días necesarios antes del evento, según la hora de Montreal.",
      ),
      type: "number",
      min: 0,
      required: true,
      defaultValue: 7,
      validate: integer(Number.MAX_SAFE_INTEGER),
      label: label("Préavis minimum (jours)", "Minimum notice (days)", "Antelación mínima (días)"),
    },
    {
      name: "maxPhotos",
      admin: help(
        "De 0 à 5 photos par demande. Zéro désactive les photos.",
        "Allow 0 to 5 photos per request. Zero disables photos.",
        "Permite de 0 a 5 fotos por solicitud. Cero desactiva las fotos.",
      ),
      type: "number",
      min: 0,
      max: 5,
      required: true,
      defaultValue: 3,
      validate: integer(5),
      label: label("Nombre maximal de photos", "Photo limit", "Máximo de fotos"),
    },
    {
      name: "intro",
      admin: help("Texte au-dessus du formulaire.", "Text above the form.", "Texto encima del formulario."),
      type: "textarea",
      localized: true,
      defaultValue: ({ locale }) => copy(locale).intro,
      label: label("Introduction", "Introduction", "Introducción"),
    },
    {
      name: "confirmationText",
      admin: help(
        "Message affiché après l’envoi et envoyé par courriel.",
        "Message shown after submission and sent by email.",
        "Mensaje que se muestra al enviar la solicitud y se envía por correo.",
      ),
      type: "textarea",
      localized: true,
      required: true,
      defaultValue: ({ locale }) => copy(locale).confirmation,
      label: label("Confirmation", "Confirmation", "Confirmación"),
    },
  ],
}

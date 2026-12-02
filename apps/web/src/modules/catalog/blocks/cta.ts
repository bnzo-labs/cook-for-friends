import type { Block } from "payload"

export const CtaBlock: Block = {
  slug: "cta",
  interfaceName: "CtaBlock",
  labels: { singular: { fr: "Appel à l'action", en: "Call to action", es: "Llamada a la acción" }, plural: { fr: "Appels à l'action", en: "Calls to action", es: "Llamadas a la acción" } },
  fields: [
    { name: "heading", type: "text", required: true, localized: true },
    { name: "body", type: "textarea", localized: true },
    { name: "buttonLabel", type: "text", required: true, localized: true },
    { name: "buttonHref", type: "text", required: true },
  ],
}

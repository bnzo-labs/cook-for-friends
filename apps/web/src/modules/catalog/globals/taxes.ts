import { ValidationError } from "payload"
import { getStripeClient } from "@/lib/stripe"

const setup = {
  fr: "Dans Stripe Tax, terminez la configuration et activez une inscription au Canada.",
  en: "Complete Stripe Tax setup and activate a Canadian registration.",
  es: "Completa la configuración de Stripe Tax y activa un registro en Canadá.",
}
const unavailable = {
  fr: "Impossible de vérifier Stripe Tax. Réessayez plus tard.",
  en: "Could not reach Stripe Tax. Try again later.",
  es: "No se pudo conectar con Stripe Tax. Inténtalo más tarde.",
}

async function ready() {
  const tax = getStripeClient().tax
  if ((await tax.settings.retrieve()).status !== "active") return false
  for await (const registration of tax.registrations.list({ status: "active" })) {
    if (registration.country === "CA") return true
  }
  return false
}

export async function checkTaxChange(previous: unknown, next: unknown, language: string) {
  if (previous === true || next !== true) return
  let error = setup
  try {
    if (await ready()) return
  } catch {
    error = unavailable
  }
  const message = error[language === "en" || language === "es" ? language : "fr"]
  throw new ValidationError({ errors: [{ path: "chargeTaxes", message }] })
}

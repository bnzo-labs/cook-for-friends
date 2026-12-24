import type { Field } from "payload"
import { dollarsField } from "@/lib/dollars"

export const t = (fr: string, en: string, es: string) => ({ fr, en, es })
export const group = t("Desserts", "Desserts", "Postres")
type Translation = ReturnType<typeof t>

export function amount(
  cents: string,
  label: Translation,
  description: Translation,
  defaultValue?: number,
): Field[] {
  return [
    dollarsField({ name: cents + "Dollars", cents, label, description, required: true, defaultCents: defaultValue }),
    {
      name: cents,
      type: "number",
      required: true,
      min: 0,
      defaultValue,
      admin: { hidden: true },
      validate: (value: unknown) =>
        (Number.isSafeInteger(value) && Number(value) >= 0) ||
        "Cents invalides / Invalid cents / Centavos no válidos",
    },
  ]
}

import type { Field } from "payload"

import type { Lang } from "../frame/strings"

/** True when any field, at any depth (rows, tabs, groups, arrays, blocks), holds translated text. */
export function hasLocalizedFields(fields: readonly Field[] | undefined): boolean {
  return (fields ?? []).some((field) => {
    if ("localized" in field && field.localized) return true
    if (field.type === "tabs") return field.tabs.some((tab) => ("localized" in tab && tab.localized) || hasLocalizedFields(tab.fields))
    if (field.type === "blocks") return field.blocks.some((b) => hasLocalizedFields(b.fields))
    return "fields" in field ? hasLocalizedFields(field.fields) : false
  })
}

/** "Add course", "Añadir curso": the main button names the thing. */
export function addLabel(lang: Lang, singular: string): string {
  const noun = singular.toLocaleLowerCase(lang)
  return lang === "en" ? `Add ${noun}` : `Añadir ${noun}`
}

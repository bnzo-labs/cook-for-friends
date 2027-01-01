"use client"

import { getTranslation } from "@payloadcms/translations"
import { useConfig, useDocumentInfo, useTranslation } from "@payloadcms/ui"
import { useEffect } from "react"

const VARIABLE = "--cf-delete-label"

/**
 * Payload's delete dialog has a button that only says "Confirm" and no setting for its words.
 * This gives the page the words "Delete class" (the collection's own name, in the admin
 * language) as a CSS variable; `forms.css` draws them on that button. Renders nothing.
 */
export function DeleteLabel() {
  const { collectionSlug } = useDocumentInfo()
  const { getEntityConfig } = useConfig()
  const { i18n, t } = useTranslation()

  const singular = collectionSlug ? getEntityConfig({ collectionSlug })?.labels?.singular : undefined
  const noun = singular ? getTranslation(singular, i18n).toLocaleLowerCase(i18n.language) : ""
  const label = noun ? `${t("general:delete")} ${noun}` : t("general:delete")

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty(VARIABLE, JSON.stringify(label))
    return () => {
      root.style.removeProperty(VARIABLE)
    }
  }, [label])

  return null
}

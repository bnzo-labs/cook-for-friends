"use client"

import { getTranslation } from "@payloadcms/translations"
import { useConfig, useDocumentInfo, useTranslation } from "@payloadcms/ui"

import { SetDocumentTitle } from "./SetDocumentTitle"

/**
 * A new record has no name, so Payload's page title (an `h1`) would read "[Untitled]". This gives
 * that same `h1` the words for what is being created ("New class"), so the page has one visible
 * heading that screen readers find. Existing records keep their own title.
 */
export function NewRecordTitle() {
  const { collectionSlug, id } = useDocumentInfo()
  const { getEntityConfig } = useConfig()
  const { i18n, t } = useTranslation()
  if (id || !collectionSlug) return null

  const singular = getEntityConfig({ collectionSlug })?.labels?.singular
  const noun = singular ? getTranslation(singular, i18n).toLocaleLowerCase(i18n.language) : ""
  const text = t("general:creatingNewLabel", { label: noun || t("general:document") })
  const title = text.charAt(0).toLocaleUpperCase(i18n.language) + text.slice(1)
  return <SetDocumentTitle title={title} marker="new" />
}

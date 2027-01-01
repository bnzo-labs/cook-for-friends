"use client"

import { getTranslation } from "@payloadcms/translations"
import { useConfig, useDocumentInfo, useTranslation } from "@payloadcms/ui"
import { useEffect } from "react"

/**
 * Payload's delete dialogs have a button that only says "Confirm": `DeleteDocument` and
 * `DeleteMany` never pass `confirmLabel` to `ConfirmationModal`. This component gives that button
 * real words ("Delete class" on a record, "Delete" on a list) by writing them into the button's
 * own text node, so the visible text and the accessible name are the same and nothing is drawn
 * with CSS. While Payload shows "Deleting…" (the cancel button is disabled) it leaves the text alone.
 *
 * Several forms can be mounted at once (a side panel over a page), and their dialogs can share a
 * slug (`delete-<id>`). The most recently mounted form with that id owns the dialog, and it goes
 * away when the form unmounts. Renders nothing.
 */

interface Owner {
  id: string | number
  label: string
}

const owners: Owner[] = []
let listLabel = ""
let listCount = 0
let observer: MutationObserver | null = null

function buttonTextNode(dialog: Element): Text | null {
  const label = dialog.querySelector("#confirm-action .btn__label")
  if (!label) return null
  const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT)
  return walker.nextNode() as Text | null
}

function apply(): void {
  for (const dialog of document.querySelectorAll("dialog")) {
    // While Payload shows "Deleting…" it disables the cancel button.
    if ((dialog.querySelector("#confirm-cancel") as HTMLButtonElement | null)?.disabled) continue
    let label: string | undefined
    if (dialog.id.startsWith("delete-")) {
      const id = dialog.id.slice("delete-".length)
      label = owners.findLast((o) => String(o.id) === id)?.label
    } else if (dialog.id.endsWith("confirm-delete-many-docs") && listCount > 0) {
      label = listLabel
    }
    if (!label) continue
    const node = buttonTextNode(dialog)
    if (node && node.data !== label) node.data = label
  }
}

function start(): void {
  if (observer || typeof document === "undefined") return
  observer = new MutationObserver(apply)
  observer.observe(document.body, { childList: true, subtree: true })
}

function stop(): void {
  if (owners.length > 0 || listCount > 0) return
  observer?.disconnect()
  observer = null
}

export function DeleteLabel() {
  const { collectionSlug, id } = useDocumentInfo()
  const { getEntityConfig } = useConfig()
  const { i18n, t } = useTranslation()

  const singular = collectionSlug ? getEntityConfig({ collectionSlug })?.labels?.singular : undefined
  const noun = singular ? getTranslation(singular, i18n).toLocaleLowerCase(i18n.language) : ""
  const verb = t("general:delete")
  const label = id && noun ? `${verb} ${noun}` : verb

  useEffect(() => {
    const owner: Owner | null = id ? { id, label } : null
    if (owner) owners.push(owner)
    else {
      listLabel = label
      listCount += 1
    }
    start()
    apply()
    return () => {
      if (owner) owners.splice(owners.indexOf(owner), 1)
      else listCount -= 1
      stop()
    }
  }, [id, label])

  return null
}

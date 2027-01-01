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
 * slug (`delete-<id>`). Each dialog is matched to its form by the collection name in its own text;
 * when that is not certain the button says just "Delete". Renders nothing.
 */

interface Owner {
  id: string | number
  label: string
  noun: string
  verb: string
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

/** The words Payload writes before the record's title: "… eliminar <collection> <strong>title</strong>". */
function wordsBeforeTitle(dialog: Element): string {
  const content = dialog.querySelector(".confirmation-modal__content")
  const title = content?.querySelector("strong")
  if (!content || !title) return ""
  const range = document.createRange()
  const heading = content.querySelector("h1")
  if (heading) range.setStartAfter(heading)
  else range.setStart(content, 0)
  range.setEndBefore(title)
  return range.toString().toLocaleLowerCase()
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/**
 * Payload names the dialog only by record id, so a class and a course with the same id share it
 * and both dialogs can be open. The collection is read from the dialog itself: the owner whose
 * name stands before the title. If no single owner fits, the plain verb is shown.
 */
function labelFromDialog(dialog: Element, id: string): string | undefined {
  const candidates = owners.filter((o) => String(o.id) === id)
  if (candidates.length === 0) return undefined
  const before = wordsBeforeTitle(dialog)
  const matching = candidates.filter(
    (o) => o.noun && new RegExp(`(^|[^\\p{L}])${escapeRegExp(o.noun)}([^\\p{L}]|$)`, "u").test(before),
  )
  const labels = new Set(matching.map((o) => o.label))
  return labels.size === 1 ? matching[0]!.label : candidates[0]!.verb
}

function apply(): void {
  for (const dialog of document.querySelectorAll("dialog")) {
    // While Payload shows "Deleting…" it disables the cancel button.
    if ((dialog.querySelector("#confirm-cancel") as HTMLButtonElement | null)?.disabled) continue
    let label: string | undefined
    if (dialog.id.startsWith("delete-")) {
      const id = dialog.id.slice("delete-".length)
      label = labelFromDialog(dialog, id)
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
    const owner: Owner | null = id ? { id, label, noun, verb } : null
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
  }, [id, label, noun, verb])

  return null
}

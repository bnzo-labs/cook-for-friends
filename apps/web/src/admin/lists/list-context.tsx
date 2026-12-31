import { DefaultListView } from "@payloadcms/ui"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { createLocalReq, type PayloadRequest, type ListViewServerProps } from "payload"
import type { ComponentType, ReactNode } from "react"

import { isStaff } from "@/modules/identity"

import { ClassPanel } from "../home/ClassPanel"
import { loadClassPanel, type PanelData } from "../home/panel-data"
import { langOf, strings, type Lang, type Strings } from "../frame/strings"
import { parsePage, parseRecordId } from "./list-params"
import { listWords } from "./strings"

export type ListProps = ListViewServerProps & Record<string, unknown>

/** Props Payload gives a custom list that are not for the browser. */
const SERVER_ONLY = ["collectionConfig", "data", "i18n", "limit", "listSearchableFields", "locale", "params", "payload", "permissions", "searchParams", "user"]

/**
 * Payload renders a collection's list component in two places: the list page and the drawers
 * that pick a document from another form. Drawers load it through a server function, which
 * always carries the `next-action` header; pages never do. In a drawer we show Payload's own list
 * so picking still works.
 */
export async function isDrawer(): Promise<boolean> {
  return (await headers()).has("next-action")
}

export function payloadDrawerList(props: ListProps): ReactNode {
  const clientProps = Object.fromEntries(Object.entries(props).filter(([k]) => !SERVER_ONLY.includes(k)))
  const DefaultList = DefaultListView as unknown as ComponentType<Record<string, unknown>>
  return <DefaultList {...clientProps} />
}

export type Ready = {
  req: PayloadRequest
  admin: string
  lang: Lang
  t: Strings
  w: ReturnType<typeof listWords>
  page: number
  /** The open record: the value of `?class=`, `?order=` or `?customer=`. */
  openId: number | null
  rawFilter: string | string[] | undefined
}

/** The signed-in staff member, the language and the URL values. Others go to the login page. */
export async function readyFor(props: ListProps, param = "class"): Promise<Ready> {
  const admin = props.payload.config.routes.admin || "/admin"
  if (!props.user || !isStaff(props.user)) redirect(`${admin}/login`)
  const req = await createLocalReq({ user: props.user }, props.payload)
  const lang = langOf(props.i18n?.language)
  const sp = props.searchParams ?? {}
  return {
    req,
    admin,
    lang,
    t: strings(lang),
    w: listWords(lang),
    page: parsePage(sp.page),
    openId: parseRecordId(sp[param]),
    rawFilter: sp.filter,
  }
}

export const logFailure = (what: string) => (e: unknown): null => {
  console.error(what, e instanceof Error ? e.name : "unknown")
  return null
}

/** The class panel for the open class, or nothing when no class is open. */
export async function panelFor(r: Ready, closeHref: string, backLabel: string, entry?: number | null): Promise<ReactNode> {
  if (r.openId === null) return null
  let data: PanelData | null = null
  let failed = false
  try {
    data = await loadClassPanel(r.req, r.openId, r.lang)
  } catch (e) {
    logFailure("list.panel.failed")(e)
    failed = true
  }
  return (
    <ClassPanel
      entry={entry}
      data={data}
      loadFailed={failed}
      classId={r.openId}
      closeHref={closeHref}
      admin={r.admin}
      lang={r.lang}
      t={{ ...r.t, notFoundBack: backLabel }}
    />
  )
}

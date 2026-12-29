import { getTranslation } from "@payloadcms/translations"
import type { I18nClient } from "@payloadcms/translations"
import type { Payload, SanitizedPermissions, VisibleEntities } from "payload"

import { buildMenu, type Entity, type Menu } from "./menu-model"
import { langOf, type Lang } from "./strings"

export type FrameProps = {
  payload: Payload
  i18n: I18nClient
  permissions?: SanitizedPermissions
  visibleEntities?: VisibleEntities
}

type Label = Parameters<typeof getTranslation>[0]

const labelOf = (label: unknown, slug: string, i18n: I18nClient): string => {
  if (!label) return slug
  try {
    const text = getTranslation(label as Label, i18n)
    return typeof text === "string" && text ? text : slug
  } catch {
    return slug
  }
}

/** The collections and globals the person can see, with their labels in the admin language. */
export function visibleEntities({ payload, i18n, visibleEntities: visible }: FrameProps): Entity[] {
  if (!visible) return []
  const collections = payload.config.collections
    .filter((c) => visible.collections.includes(c.slug))
    .map((c): Entity => ({ kind: "collection", slug: c.slug, label: labelOf(c.labels?.plural, c.slug, i18n) }))
  const globals = payload.config.globals
    .filter((g) => visible.globals.includes(g.slug))
    .map((g): Entity => ({ kind: "global", slug: g.slug, label: labelOf(g.label, g.slug, i18n) }))
  return [...collections, ...globals]
}

type Access = { read?: boolean } | boolean | undefined
const allowed = (a: Access) => (typeof a === "object" ? Boolean(a?.read) : Boolean(a))

export function frameMenu(props: FrameProps): { menu: Menu; lang: Lang; adminRoute: string } {
  const lang = langOf(props.i18n?.language)
  const adminRoute = props.payload.config.routes.admin || "/admin"
  const permissions = props.permissions
  const menu = buildMenu({
    lang,
    adminRoute,
    entities: visibleEntities(props),
    canRead: (kind, slug) =>
      kind === "collection"
        ? allowed(permissions?.collections?.[slug] as Access)
        : allowed(permissions?.globals?.[slug] as Access),
  })
  return { menu, lang, adminRoute }
}

export function canCreate(permissions: SanitizedPermissions | undefined, slug: string): boolean {
  const access = permissions?.collections?.[slug] as { create?: boolean } | undefined
  return Boolean(access?.create)
}

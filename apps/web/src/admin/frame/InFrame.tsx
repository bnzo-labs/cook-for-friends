import { DefaultTemplate } from "@payloadcms/next/templates"
import type { AdminViewServerProps } from "payload"
import type { ReactNode } from "react"

/**
 * Payload adds its template (menu, top bar) to its own screens and to the dashboard,
 * but not to custom views: those render the template themselves. Used by Revenue and More.
 */
export function InFrame({ view, children }: { view: AdminViewServerProps; children: ReactNode }) {
  const { initPageResult, params, searchParams } = view
  const { req, permissions, visibleEntities, locale } = initPageResult
  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={params}
      payload={req.payload}
      permissions={permissions}
      req={req}
      searchParams={searchParams}
      user={req.user ?? undefined}
      visibleEntities={{ collections: visibleEntities.collections, globals: visibleEntities.globals }}
    >
      {children}
    </DefaultTemplate>
  )
}

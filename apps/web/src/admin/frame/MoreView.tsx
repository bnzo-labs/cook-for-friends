import { redirect } from "next/navigation"
import type { AdminViewServerProps } from "payload"

import { isStaff } from "@/modules/identity"

import "./frame.css"
import "./pages.css"
import { frameMenu } from "./frame-data"
import { InFrame } from "./InFrame"
import { NavLink } from "./NavLink"
import { strings } from "./strings"

/**
 * `/admin/more`: the whole menu as one page. It is where the phone's "More" tab leads,
 * and it works on every screen size.
 */
export function MoreView(view: AdminViewServerProps) {
  const { req, permissions, visibleEntities } = view.initPageResult
  if (!isStaff(req.user)) redirect(`${req.payload.config.routes.admin}/login`)
  const { menu, lang, adminRoute } = frameMenu({ payload: req.payload, i18n: req.i18n, permissions, visibleEntities })
  const t = strings(lang)
  const groups = [
    ...menu.groups.filter((g) => g.id !== "home"),
    ...(menu.more.length ? [{ id: "other", label: t.more, items: menu.more }] : []),
  ]
  return (
    <InFrame view={view}>
    <main className="cff-view cff-more">
      <h1>{t.moreTitle}</h1>
      {groups.map((g) => (
        <section key={g.id} aria-labelledby={`cff-more-${g.id}`}>
          <h2 id={`cff-more-${g.id}`}>{g.label}</h2>
          <ul>
            {g.items.map((item) => (
              <li key={item.id}>
                <NavLink item={item}>{item.label}</NavLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section aria-label={t.account}>
        <ul>
          <li>
            <NavLink item={{ href: `${adminRoute}/account` }}>{t.account}</NavLink>
          </li>
          <li>
            <a href={`${adminRoute}/logout`}>{t.logOut}</a>
          </li>
        </ul>
      </section>
    </main>
    </InFrame>
  )
}

export default MoreView

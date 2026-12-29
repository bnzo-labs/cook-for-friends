import "./frame.css"
import { frameMenu, type FrameProps } from "./frame-data"
import type { MenuGroup, MenuItem } from "./menu-model"
import { phoneTabs } from "./menu-model"
import { NavLink, PhoneTabs } from "./NavLink"
import { strings } from "./strings"

const LOGO = { src: "/brand/logo-horizontal-color.png", width: 640, height: 280 }

function Group({ group }: { group: MenuGroup }) {
  const labelId = `cff-nav-${group.id}`
  return (
    <section aria-labelledby={group.label ? labelId : undefined}>
      {group.label ? <h2 id={labelId}>{group.label}</h2> : null}
      <ul>
        {group.items.map((item) => (
          <li key={item.id}>
            <NavLink item={item}>{item.label}</NavLink>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function MoreLinks({ items }: { items: MenuItem[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>
          <NavLink item={item}>{item.label}</NavLink>
        </li>
      ))}
    </ul>
  )
}

/**
 * The admin menu (`admin.components.Nav`). Server component: links come from what the
 * signed-in person can see and read. On phones the left menu is hidden and the bottom bar
 * takes over; its "More" tab opens the full menu at `/admin/more`.
 */
export function AdminNav(props: FrameProps) {
  const { menu, lang, adminRoute } = frameMenu(props)
  const t = strings(lang)
  const tabs = phoneTabs(menu, lang, adminRoute).map((tab) => ({ ...tab, more: tab.id === "more" }))
  return (
    <>
      <nav className="cff-nav" aria-label={t.mainMenu}>
        <a className="cff-nav__logo" href={adminRoute}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO.src} width={LOGO.width} height={LOGO.height} alt="Cook For Friends" />
        </a>
        {menu.groups.map((g) => (
          <Group key={g.id} group={g} />
        ))}
        {menu.more.length > 0 ? (
          <details className="cff-nav__more">
            <summary>{t.more}</summary>
            <MoreLinks items={menu.more} />
          </details>
        ) : null}
        <div className="cff-nav__account">
          <ul>
            <li>
              <NavLink item={{ href: `${adminRoute}/account` }}>{t.account}</NavLink>
            </li>
            <li>
              {/* Plain link: Payload's logout route clears the session and redirects. */}
              <a href={`${adminRoute}/logout`}>{t.logOut}</a>
            </li>
          </ul>
        </div>
      </nav>
      <PhoneTabs tabs={tabs} label={t.menu} />
    </>
  )
}

export default AdminNav

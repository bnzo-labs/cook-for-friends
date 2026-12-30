import { SearchBox } from "../search/SearchBox"
import "./frame.css"
import "./pages.css"
import { canCreate, type FrameProps } from "./frame-data"
import { NavLink } from "./NavLink"
import { langOf, strings } from "./strings"

const LOGO = { src: "/brand/logo-horizontal-color.png", width: 640, height: 280 }

/**
 * The bar above every admin screen (`admin.components.header`): "Add class" at the right.
 * On phones the bar also carries the logo, because the left menu is hidden.
 */
export function AdminHeader(props: FrameProps) {
  const lang = langOf(props.i18n?.language)
  const t = strings(lang)
  const adminRoute = props.payload.config.routes.admin || "/admin"
  const addClass = canCreate(props.permissions, "sessions")
  return (
    <header className="cff-top">
      <a className="cff-top__logo" href={adminRoute}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO.src} width={LOGO.width} height={LOGO.height} alt="Cook For Friends" />
      </a>
      <SearchBox lang={lang} />
      {addClass ? (
        <NavLink item={{ href: `${adminRoute}/collections/sessions/create` }} className="cff-add" onlyExact>
          {t.addClass}
        </NavLink>
      ) : null}
    </header>
  )
}

export default AdminHeader

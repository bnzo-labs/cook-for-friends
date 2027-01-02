import { SearchBox } from "../search/SearchBox"
import "./frame.css"
import "./pages.css"
import "../forms/forms.css"
import type { FrameProps } from "./frame-data"
import { langOf } from "./strings"

const LOGO = { src: "/brand/logo-horizontal-color.png", width: 640, height: 280 }

/**
 * The bar above every admin screen (`admin.components.header`): the search. "Add class" is no
 * longer here: it is the main button of Home and Classes, at the right of their title.
 * On phones the bar also carries the logo, because the left menu is hidden.
 */
export function AdminHeader(props: FrameProps) {
  const lang = langOf(props.i18n?.language)
  const adminRoute = props.payload.config.routes.admin || "/admin"
  return (
    <header className="cff-top">
      <a className="cff-top__logo" href={adminRoute}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO.src} width={LOGO.width} height={LOGO.height} alt="Cook For Friends" />
      </a>
      <SearchBox lang={lang} />
    </header>
  )
}

export default AdminHeader

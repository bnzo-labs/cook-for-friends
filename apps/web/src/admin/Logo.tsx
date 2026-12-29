import "./frame/login.css"
import { PasswordHint } from "./frame/PasswordHint"

const LOGO = { src: "/brand/logo-horizontal-color.png", width: 640, height: 280 }

/**
 * The logo above the login, forgot-password and log-out forms: the same picture as the new
 * top bar. It carries no words of its own, so nothing here depends on the chosen language.
 */
export function Logo() {
  return (
    <span className="cff-login-logo">
      <PasswordHint />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={LOGO.src} width={LOGO.width} height={LOGO.height} alt="Cook For Friends" />
    </span>
  )
}

export default Logo

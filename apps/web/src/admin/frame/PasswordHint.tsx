"use client"

import { useEffect } from "react"

/**
 * Payload's login form marks the password `autocomplete="off"` and has no setting for it, so
 * password managers may not offer the saved password. This names the field for them.
 * Only the login form: the reset form asks for a new password. Renders nothing.
 */
export function PasswordHint() {
  useEffect(() => {
    document.querySelector(".login__form input#field-password")?.setAttribute("autocomplete", "current-password")
  }, [])
  return null
}

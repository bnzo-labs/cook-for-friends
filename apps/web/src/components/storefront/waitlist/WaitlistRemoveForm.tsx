"use client"

import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"

type Phase = "idle" | "submitting" | "done" | "invalid" | "error"

/**
 * Confirm-only: the page load never changes state; this click POSTs the token.
 * Same look as the sign-in pages: each state has its own title (the only h1), and a new state takes the focus.
 */
export function WaitlistRemoveForm({ token }: { token: string | null }) {
  const t = useTranslations("storefront.waitlist.remove")
  const [phase, setPhase] = useState<Phase>(token ? "idle" : "invalid")
  const inFlight = useRef(false)
  const title = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (phase === "done" || phase === "invalid") title.current?.focus()
  }, [phase])

  async function confirm() {
    if (!token || inFlight.current) return
    inFlight.current = true
    setPhase("submitting")
    // Strip the token from the address bar and history right away.
    window.history.replaceState(window.history.state, "", window.location.pathname)
    try {
      const res = await fetch("/api/waitlist/remove", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ token }),
      })
      setPhase(res.ok ? "done" : res.status === 400 ? "invalid" : "error")
    } catch {
      setPhase("error")
    }
    inFlight.current = false
  }

  if (phase === "done") {
    return (
      <>
        <h1 id="waitlist-remove-heading" ref={title} tabIndex={-1} className="acc-title">
          {t("done_title")}
        </h1>
        <div className="acc-auth">
          <p role="status" data-waitlist-removed className="acc-sent">
            {t("done")}
          </p>
        </div>
      </>
    )
  }
  if (phase === "invalid") {
    return (
      <>
        <h1 id="waitlist-remove-heading" ref={title} tabIndex={-1} className="acc-title">
          {t("invalid_title")}
        </h1>
        <div className="acc-auth">
          <div data-waitlist-remove-invalid className="acc-sent">
            <p className="acc-quiet">{t("invalid_body")}</p>
          </div>
        </div>
      </>
    )
  }
  const sending = phase === "submitting"
  return (
    <>
      <h1 id="waitlist-remove-heading" className="acc-title">
        {t("title")}
      </h1>
      <p className="cls-lead">{t("intro")}</p>
      <div className="acc-auth">
        <div className="cls-form">
          {phase === "error" ? (
            <p role="alert" className="cls-banner error">
              {t("error_generic")}
            </p>
          ) : null}
          <button type="button" className="cls-submit" onClick={confirm} disabled={sending} aria-busy={sending} data-waitlist-remove-submit>
            {sending ? t("submitting") : t("submit")}
          </button>
        </div>
      </div>
    </>
  )
}

"use client"

import { useEffect, useRef, useState } from "react"
import { useTranslations } from "next-intl"

import { Link } from "@/i18n/navigation"

type Phase = "idle" | "submitting" | "invalid" | "missing" | "error"

export interface VerifyFormProps {
  /** Token from the query string, or null when missing. Never logged or sent anywhere but the verify route. */
  token: string | null
}

/**
 * The page load never consumes the token (mail scanners prefetch links). Only
 * this click POSTs it; the 303 sets the cookie and we land on `next`.
 */
export function VerifyForm({ token }: VerifyFormProps) {
  const t = useTranslations("auth.verify")
  const [phase, setPhase] = useState<Phase>(token ? "idle" : "missing")

  // After a click turns out to be an expired link, the new title takes the focus (the button it replaced is gone).
  const invalidTitle = useRef<HTMLHeadingElement>(null)
  const clicked = useRef(false)
  useEffect(() => {
    if (phase === "invalid" && clicked.current) invalidTitle.current?.focus()
  }, [phase])

  async function confirm() {
    clicked.current = true
    if (!token || phase === "submitting") return
    setPhase("submitting")
    // Strip the token from the address bar and history right away.
    window.history.replaceState(window.history.state, "", window.location.pathname)
    try {
      const res = await fetch("/api/auth/magic-link/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
        credentials: "same-origin",
      })
      if (res.redirected && res.ok) {
        window.location.replace(res.url)
        return
      }
      setPhase(res.status === 400 ? "invalid" : "error")
    } catch {
      setPhase("error")
    }
  }

  if (phase === "invalid" || phase === "missing") {
    return (
      <>
        <h1 id="verify-heading" ref={invalidTitle} tabIndex={-1} className="acc-title">
          {t(phase === "missing" ? "missing_title" : "invalid_title")}
        </h1>
        <div className="acc-auth">
          <div role="alert" data-verify-invalid data-reason={phase} className="acc-sent">
            <p className="acc-quiet">{t(phase === "missing" ? "missing_body" : "invalid_body")}</p>
            <Link href="/auth/login" className="cls-cta">
              {t("request_new")}
            </Link>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <h1 id="verify-heading" className="acc-title">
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
          <button type="button" className="cls-submit" onClick={confirm} disabled={phase === "submitting"} aria-busy={phase === "submitting"} data-verify-submit>
            {phase === "submitting" ? t("submitting") : t("submit")}
          </button>
        </div>
      </div>
    </>
  )
}

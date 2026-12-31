"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { useTranslations } from "next-intl"

import { Input } from "@/components/ui/input"

type Phase = "idle" | "sending" | "sent"
type ErrorKey = "error_email" | "error_rate" | "error_generic" | null

export interface LoginFormProps {
  locale: string
  /** Raw `next` query value; identity validates it again server-side. */
  next?: string
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Magic-link request. Any 200 shows the same "check your inbox" state, whether
 * or not the address has an account (no enumeration).
 */
export function LoginForm({ locale, next }: LoginFormProps) {
  const t = useTranslations("auth.login")
  const [phase, setPhase] = useState<Phase>("idle")
  const [email, setEmail] = useState("")
  const [sentTo, setSentTo] = useState("")
  const [error, setError] = useState<ErrorKey>(null)
  const sentRef = useRef<HTMLHeadingElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const retyping = useRef(false)

  // Say the new state to screen readers and keep the keyboard where the person is.
  useEffect(() => {
    if (phase === "sent") sentRef.current?.focus()
    else if (retyping.current) {
      retyping.current = false
      inputRef.current?.focus()
    }
  }, [phase])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (phase === "sending") return
    const value = email.trim()
    if (!EMAIL_SHAPE.test(value)) {
      setError("error_email")
      return
    }
    setError(null)
    setPhase("sending")
    try {
      const res = await fetch("/api/auth/magic-link/request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: value, locale, ...(next ? { next } : {}) }),
      })
      if (res.ok) {
        setSentTo(value)
        setPhase("sent")
        return
      }
      setError(res.status === 429 ? "error_rate" : res.status === 400 ? "error_email" : "error_generic")
    } catch {
      setError("error_generic")
    }
    setPhase("idle")
  }

  if (phase === "sent") {
    return (
      <>
        <h1 id="login-heading" ref={sentRef} tabIndex={-1} className="acc-title">
          {t("sent_title")}
        </h1>
        <div className="acc-auth">
          <div role="status" data-login-sent className="acc-sent">
            <p className="acc-address" data-login-address>
              {sentTo}
            </p>
            <p>{t("sent_body")}</p>
            <p className="acc-quiet">{t("sent_hint")}</p>
            <button
              type="button"
              className="acc-btn quiet"
              onClick={() => {
                retyping.current = true
                setPhase("idle")
                setEmail("")
              }}
            >
              {t("use_other")}
            </button>
          </div>
        </div>
      </>
    )
  }

  const sending = phase === "sending"
  return (
    <>
    <h1 id="login-heading" className="acc-title">
      {t("title")}
    </h1>
    <p className="cls-lead">{t("intro")}</p>
    <div className="acc-auth">
    <form onSubmit={onSubmit} noValidate className="cls-form">
      <div className="cls-field">
        <label htmlFor="login-email">{t("email_label")}</label>
        <Input
          ref={inputRef}
          id="login-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          className="h-12"
          placeholder={t("email_placeholder")}
          value={email}
          invalid={error === "error_email"}
          aria-describedby={error === "error_email" ? "login-email-error" : undefined}
          disabled={sending}
          onChange={(e) => setEmail(e.target.value)}
        />
        {error === "error_email" ? (
          <p id="login-email-error" className="cls-error">
            {t("error_email")}
          </p>
        ) : null}
      </div>
      {error === "error_rate" || error === "error_generic" ? (
        <p role="alert" className="cls-banner error">
          {t(error)}
        </p>
      ) : null}
      <div className="cls-send">
        <button type="submit" className="cls-submit" disabled={sending} aria-busy={sending}>
          {sending ? t("sending") : t("submit")}
        </button>
        <p className="cls-note">{t("no_account_note")}</p>
      </div>
    </form>
    </div>
    </>
  )
}

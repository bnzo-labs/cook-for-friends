"use client"

import { useLocale, useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/modules/_shared"

export interface WaitlistFormProps {
  sessionId: string
  /** Prefilled from the signed-in customer (server-side read only). */
  defaultEmail: string
}

type Phase = "open" | "sending" | "done"
type FieldError = "invalid" | "rate_limited" | "generic" | null

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Waitlist form for a full class, open in the booking sheet. Always shows the same confirmation
 * (D10): no reservation, no hint whether the address was already on the list.
 * The sheet gives each class its own form (`key`), so one class's answer never shows on another.
 */
export function WaitlistForm({ sessionId, defaultEmail }: WaitlistFormProps) {
  const t = useTranslations("storefront.waitlist")
  const locale = useLocale() as Locale
  const uid = useId()
  const inputId = `${uid}-email`
  const errorId = `${uid}-error`
  const [phase, setPhase] = useState<Phase>("open")
  const [email, setEmail] = useState(defaultEmail)
  const [error, setError] = useState<FieldError>(null)
  const inFlight = useRef(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    const value = email.trim()
    if (!EMAIL_SHAPE.test(value)) {
      setError("invalid")
      return
    }
    inFlight.current = true
    setError(null)
    setPhase("sending")
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ sessionId, email: value, locale }),
      })
      if (res.ok) {
        setPhase("done")
        return
      }
      setError(res.status === 429 ? "rate_limited" : res.status === 400 ? "invalid" : "generic")
    } catch {
      setError("generic")
    }
    setPhase("open")
    inFlight.current = false
  }

  if (phase === "done") {
    return (
      <p role="status" data-waitlist-confirmation data-session-id={sessionId} className="text-sm font-medium text-fg">
        {t("confirmation")}
      </p>
    )
  }

  return (
    <div className="flex w-full flex-col gap-3" data-waitlist data-session-id={sessionId}>
      <form noValidate onSubmit={submit} className="flex w-full flex-col gap-2" data-waitlist-form>
        <label htmlFor={inputId} className="text-sm font-medium text-fg">
          {t("email_label")}
        </label>
        <Input
          id={inputId}
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          invalid={error === "invalid"}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => setEmail(e.target.value)}
        />
        <p className="text-sm text-fg-muted">{t("help")}</p>
        {error ? (
          <p id={errorId} role="alert" className="text-sm font-medium text-danger">
            {t(`error.${error}`)}
          </p>
        ) : null}
        <Button type="submit" loading={phase === "sending"} data-waitlist-submit>
          {t("submit")}
        </Button>
      </form>
    </div>
  )
}

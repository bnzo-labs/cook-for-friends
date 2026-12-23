"use client"

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import { useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FormField } from "@/components/portal/FormField"
import { cn } from "@/lib/utils"

import { parseRefusal, type Field, type Refusal } from "./errors"
import { PhotoPicker } from "./PhotoPicker"
import { photoBudget } from "./shrink-photo"
import { usePhotoList } from "./use-photo-list"

export interface CakeQuoteFormProps {
  locale: "fr" | "en"
  eventTypes: { key: string; label: string }[]
  minNoticeDays: number
  /** Earliest allowed event date (YYYY-MM-DD, Montréal calendar), computed on the server. */
  minDate: string
  maxPhotos: number
  confirmationText: string
}

type Phase = "idle" | "sending" | "sent"

const controlClass = cn(
  "w-full min-w-0 rounded-control border border-border bg-surface px-3 text-base text-fg",
  "placeholder:text-fg-muted hover:border-fg-subtle",
  "transition-[border-color] duration-(--duration-fast) ease-out",
  "focus-visible:border-focus focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
  "aria-invalid:border-danger aria-invalid:focus-visible:outline-danger",
)

/** Public cake quote request. Server refusals land next to their field; the form never resets on error. */
export function CakeQuoteForm({
  locale,
  eventTypes,
  minNoticeDays,
  minDate,
  maxPhotos,
  confirmationText,
}: CakeQuoteFormProps) {
  const t = useTranslations("quotes")
  const formRef = useRef<HTMLFormElement>(null)
  const generalRef = useRef<HTMLParagraphElement>(null)
  const sentRef = useRef<HTMLHeadingElement>(null)
  // A ref guards against two quick submits before React re-renders the disabled button.
  const submitting = useRef(false)
  const restart = useRef(false)
  const [phase, setPhase] = useState<Phase>("idle")
  const [eventType, setEventType] = useState("")
  const [refusal, setRefusal] = useState<Refusal>({ fields: {}, general: null })
  const [generalKey, setGeneralKey] = useState<"error_network" | "error_generic" | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [sentEmail, setSentEmail] = useState("")

  const max = Math.max(1, Math.min(5, maxPhotos))
  const photoList = usePhotoList(max, photoBudget(max))

  // Move focus to the first invalid field (DOM order), or to the form-level message.
  useEffect(() => {
    if (attempt === 0) return
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    ;(first ?? generalRef.current)?.focus()
  }, [attempt])

  useEffect(() => {
    if (phase === "sent") sentRef.current?.focus()
    // "Make another request" removes the focused button: put focus on the first field.
    if (phase === "idle" && restart.current) {
      restart.current = false
      formRef.current?.querySelector<HTMLElement>("#cake-name")?.focus()
    }
  }, [phase])

  const error = (field: Field) => {
    const key = refusal.fields[field]
    return key ? t(`errors.${key}`) : undefined
  }
  const clear = (field: Field) => () =>
    setRefusal((r) => (r.fields[field] ? { ...r, fields: { ...r.fields, [field]: undefined } } : r))

  function onType(event: ChangeEvent<HTMLSelectElement>) {
    setEventType(event.target.value)
    clear("eventType")()
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || photoList.processing > 0) return
    submitting.current = true
    setPhase("sending")
    setGeneralKey(null)
    setRefusal({ fields: {}, general: null })
    const form = event.currentTarget
    const body = new FormData(form)
    body.delete("photos")
    body.set("locale", locale)
    for (const photo of photoList.photos) body.append("photos", photo.file, photo.file.name)
    const email = String(body.get("email") ?? "").trim()
    let failed: Refusal | null = null
    try {
      const res = await fetch("/api/cake-requests", { method: "POST", body })
      if (res.ok) {
        setSentEmail(email.toLowerCase())
        photoList.reset()
        setPhase("sent")
        submitting.current = false
        return
      }
      const json: unknown = await res.json().catch(() => null)
      failed = parseRefusal(json, res.status)
      if (!failed.general && Object.keys(failed.fields).length === 0) setGeneralKey("error_generic")
    } catch {
      setGeneralKey("error_network")
    }
    if (failed) setRefusal(failed)
    submitting.current = false
    setPhase("idle")
    setAttempt((n) => n + 1)
  }

  if (phase === "sent") {
    return (
      <div
        role="status"
        data-cake-sent
        className="flex flex-col gap-3 rounded-card border border-border bg-surface p-6 shadow-card"
      >
        <h2
          ref={sentRef}
          tabIndex={-1}
          className="font-display text-xl font-semibold text-fg focus:outline-none"
        >
          {t("form.sent_title")}
        </h2>
        <p className="text-fg">{confirmationText}</p>
        <p className="text-fg">{t("form.sent_email_note", { email: sentEmail })}</p>
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => {
            setEventType("")
            restart.current = true
            setPhase("idle")
          }}
        >
          {t("form.sent_again")}
        </Button>
      </div>
    )
  }

  const sending = phase === "sending"
  const generalMessage = refusal.general
    ? t(`errors.${refusal.general}`)
    : generalKey
      ? t(`form.${generalKey}`)
      : null
  const summary = Object.values(refusal.fields).some(Boolean) ? t("form.error_summary") : null

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      data-cake-form
      className="flex flex-col gap-5 rounded-card border border-border bg-surface p-6 shadow-card"
    >
      <p className="text-sm text-fg-muted">{t("form.required_note")}</p>
      {generalMessage || summary ? (
        <p
          ref={generalRef}
          tabIndex={-1}
          role="alert"
          className="rounded-control border border-danger px-3 py-2 text-sm font-medium text-danger focus:outline-none"
        >
          {generalMessage ?? summary}
        </p>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="cake-name" label={t("form.name")} error={error("name")}>
          {(c) => (
            <Input {...c} name="name" autoComplete="name" required maxLength={200} onChange={clear("name")} />
          )}
        </FormField>
        <FormField id="cake-phone" label={t("form.phone")} error={error("phone")}>
          {(c) => (
            <Input
              {...c}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              maxLength={64}
              onChange={clear("phone")}
            />
          )}
        </FormField>
      </div>
      <FormField id="cake-email" label={t("form.email")} error={error("email")}>
        {(c) => (
          <Input
            {...c}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={254}
            onChange={clear("email")}
          />
        )}
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="cake-event-type" label={t("form.event_type")} error={error("eventType")}>
          {(c) => (
            <select
              {...c}
              name="eventType"
              required
              value={eventType}
              onChange={onType}
              className={cn(controlClass, "h-11")}
            >
              <option value="">{t("form.event_type_placeholder")}</option>
              {eventTypes.map((type) => (
                <option key={type.key} value={type.key}>
                  {type.label}
                </option>
              ))}
            </select>
          )}
        </FormField>
        {eventType === "other" ? (
          <FormField id="cake-event-other" label={t("form.event_other")} error={error("eventTypeOther")}>
            {(c) => (
              <Input {...c} name="eventTypeOther" required maxLength={500} onChange={clear("eventTypeOther")} />
            )}
          </FormField>
        ) : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="cake-date"
          label={t("form.event_date")}
          help={t("form.event_date_help", { days: minNoticeDays })}
          error={error("eventDate")}
        >
          {(c) => (
            <Input {...c} name="eventDate" type="date" required min={minDate} onChange={clear("eventDate")} />
          )}
        </FormField>
        <FormField id="cake-guests" label={t("form.guests")} error={error("guests")}>
          {(c) => (
            <Input
              {...c}
              name="guests"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              onChange={clear("guests")}
            />
          )}
        </FormField>
      </div>

      <FormField id="cake-idea" label={t("form.idea")} help={t("form.idea_help")} error={error("idea")}>
        {(c) => (
          <textarea
            {...c}
            name="idea"
            rows={6}
            required
            maxLength={3000}
            onChange={clear("idea")}
            className={cn(controlClass, "min-h-32 py-2")}
          />
        )}
      </FormField>

      <PhotoPicker max={max} list={photoList} error={error("photos")} onPick={clear("photos")} />

      {/* Trap field for bots: hidden from people and assistive tech, must stay empty. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <input type="text" name="website" aria-label="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      <Button type="submit" loading={sending} disabled={photoList.processing > 0} className="sm:self-start">
        {sending ? t("form.sending") : t("form.submit")}
      </Button>
    </form>
  )
}

"use client"

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react"
import { useTranslations } from "next-intl"

import { Input } from "@/components/ui/input"

import { FormField } from "./FormField"
import type { ProfileActionState } from "./profile-state"
import { PROFILE_FIELDS, type ProfileField, type ProfileFieldError } from "./profile-validation"

export type ProfileFormValues = {
  email: string
  firstName: string
  lastName: string
  phone: string
  dietaryNotes: string
  preferredLocale: "fr" | "en"
  marketingConsent: boolean
}

export interface ProfileFormProps {
  values: ProfileFormValues
  /** True right after a locale-switch redirect, so the confirmation survives the navigation. */
  savedFlash: boolean
  action: (prev: ProfileActionState, data: FormData) => Promise<ProfileActionState>
}

const FIELD_ID: Record<ProfileField, string> = {
  firstName: "profile-first",
  lastName: "profile-last",
  phone: "profile-phone",
  dietaryNotes: "profile-dietary",
  preferredLocale: "profile-language",
}

/**
 * The profile, in the look of the booking form. The form has the server action as its `action`, so without
 * JavaScript (or before it has loaded) it posts and saves, and no field ever reaches the address. With
 * JavaScript `onSubmit` takes over and prevents the default, so React never resets the form: after an error
 * nothing the person typed is lost.
 */
export function ProfileForm({ values, savedFlash, action }: ProfileFormProps) {
  const t = useTranslations("portal.profile")
  const [state, formAction, pending] = useActionState<ProfileActionState, FormData>(action, { status: "idle" })
  // The result is about what was sent: it goes away when the person edits after the answer. Edits made while a
  // save is running do not count, or a failed save could be hidden.
  const [edited, setEdited] = useState(false)
  // Edits made while a save runs: the answer then describes older values, so a success must not say "saved".
  const [editedDuringSave, setEditedDuringSave] = useState(false)
  const inFlight = useRef(false)
  // A field's error stays until the next answer, so fixing one field does not hide the others.
  const errors = state.status === "error" ? (state.errors ?? {}) : {}

  useEffect(() => {
    if (!pending) inFlight.current = false
  }, [pending])

  // Focus the first field with an error, once per answer.
  useEffect(() => {
    if (state.status !== "error" || !state.errors) return
    const first = PROFILE_FIELDS.find((f) => state.errors?.[f])
    if (first) document.getElementById(FIELD_ID[first])?.focus()
  }, [state])

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    setEdited(false)
    setEditedDuringSave(false)
    const data = new FormData(event.currentTarget)
    startTransition(() => formAction(data))
  }

  const err = (field: ProfileField): string | undefined => {
    const e: ProfileFieldError | undefined = errors[field]
    if (!e) return undefined
    return e.code === "too_long" ? t("errors.too_long", { max: e.max }) : t(`errors.${e.code}`)
  }
  const saved = !pending && !edited && !editedDuringSave && (state.status === "saved" || (state.status === "idle" && savedFlash))
  const failed = !pending && !edited && state.status === "error"

  return (
    <form
      action={formAction}
      onSubmit={onSubmit}
      onChange={() => {
        if (inFlight.current) setEditedDuringSave(true)
        else setEdited(true)
      }}
      noValidate
      aria-busy={pending}
      className="cls-form acc-profile"
    >
      <FormField look="site" id="profile-email" label={t("email_label")} help={t("email_help")} className="acc-w-lg">
        {(c) => <Input {...c} name="email" type="email" value={values.email} readOnly className="h-12 bg-surface-muted" />}
      </FormField>
      <div className="acc-pair">
        <FormField look="site" id="profile-first" label={t("first_name")} error={err("firstName")}>
          {(c) => <Input {...c} name="firstName" autoComplete="given-name" defaultValue={values.firstName} className="h-12" />}
        </FormField>
        <FormField look="site" id="profile-last" label={t("last_name")} error={err("lastName")}>
          {(c) => <Input {...c} name="lastName" autoComplete="family-name" defaultValue={values.lastName} className="h-12" />}
        </FormField>
      </div>
      <FormField look="site" id="profile-phone" label={t("phone")} help={t("phone_help")} error={err("phone")} className="acc-w-md">
        {(c) => <Input {...c} name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={values.phone} className="h-12" />}
      </FormField>
      <FormField look="site" id="profile-dietary" label={t("dietary")} help={t("dietary_help")} error={err("dietaryNotes")} className="acc-w-lg">
        {(c) => <textarea {...c} name="dietaryNotes" rows={4} defaultValue={values.dietaryNotes} className="acc-area" />}
      </FormField>
      <FormField look="site" id="profile-language" label={t("language")} help={t("language_help")} error={err("preferredLocale")} className="acc-w-sm">
        {(c) => (
          <select {...c} name="preferredLocale" defaultValue={values.preferredLocale} className="acc-select">
            <option value="fr">{t("lang_fr")}</option>
            <option value="en">{t("lang_en")}</option>
          </select>
        )}
      </FormField>
      <div className="cls-field acc-w-lg">
        <label htmlFor="profile-consent" className="acc-check">
          <input id="profile-consent" type="checkbox" name="marketingConsent" defaultChecked={values.marketingConsent} aria-describedby="profile-consent-help" />
          <span>{t("consent")}</span>
        </label>
        <p id="profile-consent-help" className="cls-hint acc-check-help">
          {t("consent_help")}
        </p>
      </div>
      <div className="acc-save">
        <button type="submit" className="acc-btn" disabled={pending} aria-busy={pending}>
          {pending ? t("saving") : t("save")}
        </button>
        <div aria-live="polite" className="acc-result empty:hidden">
          {failed && state.status === "error" && !state.errors ? <p className="cls-error">{t("error_generic")}</p> : null}
          {failed && state.status === "error" && state.errors ? <p className="cls-error">{t("error_summary")}</p> : null}
          {saved ? (
            <p data-profile-saved className="acc-saved">
              {t("saved")}
            </p>
          ) : null}
        </div>
      </div>
    </form>
  )
}

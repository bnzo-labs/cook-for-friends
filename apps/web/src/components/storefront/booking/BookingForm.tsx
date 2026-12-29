"use client"

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react"
import { useTranslations } from "next-intl"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import "../classes/classes.css"
import { GuestFields } from "./GuestFields"
import { SeatPicker } from "./SeatPicker"
import { CHECKOUT_SLOW_MS, submitCheckout } from "./booking-api"
import {
  applyAvailability,
  effectiveBuyerEmail,
  formatCents,
  guestCountFor,
  lineTotalCents,
} from "./booking-state"
import {
  EMPTY_GUEST,
  buildCheckoutBody,
  clampQuantity,
  fieldKeyToId,
  validateBooking,
  type FieldError,
  type FieldErrors,
  type GuestDraft,
} from "./booking-validation"

/** Nothing to subscribe to: only the difference between the server render (false) and the browser (true) is used. */
const noSubscription = () => () => {}

export interface BookingFormProps {
  locale: "fr" | "en"
  courseId: number
  /** null for online courses (quantity fixed at 1, no guests). */
  sessionId: number | null
  initialQuantity: number
  /** min(maxSeatsPerPurchase, available) computed server-side. */
  maxQuantity: number
  soldOut: boolean
  unitPriceCents: number
  holdMinutes: number
  /** Pre-formatted "{total}" is built client-side from this locale tag. */
  currencyLocale: string
  taxNote: string
  /** The booking page keeps `?qty=` in the address; the sheet beside the list does not touch it. */
  syncUrl?: boolean
  /** Called when the number of places changes. */
  onQuantityChange?: (quantity: number) => void
  /** Called when checkout says how many places are really left. */
  onAvailability?: (left: number) => void
  /** Called with true while a checkout request is on its way, false when it ends without leaving the page. */
  onBusyChange?: (busy: boolean) => void
}

type Banner = { text: string }

/**
 * The one booking form: seats, buyer email and guests from two places, total, button to Stripe.
 * Used in the sheet beside the class list, on the class page and on the booking page.
 */
export function BookingForm(props: BookingFormProps) {
  const { locale, courseId, sessionId, unitPriceCents, holdMinutes, currencyLocale } = props
  const t = useTranslations("storefront.booking")
  const te = useTranslations("errors")
  const isOnline = sessionId === null

  const [maxQty, setMaxQty] = useState(props.maxQuantity)
  const [soldOut, setSoldOut] = useState(props.soldOut)
  const [quantity, setQuantity] = useState(isOnline ? 1 : clampQuantity(props.initialQuantity, props.maxQuantity))
  const [buyerEmail, setBuyerEmail] = useState("")
  const [guests, setGuests] = useState<GuestDraft[]>(() => Array.from({ length: 9 }, () => EMPTY_GUEST))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState<Banner | null>(null)
  const [loading, setLoading] = useState(false)
  const [slow, setSlow] = useState(false)
  // False until the page's script has run: before that, a submit would put names and emails in the address.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false)
  const submitting = useRef(false)
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bannerRef = useRef<HTMLDivElement>(null)
  const onBusyChange = useRef(props.onBusyChange)
  useEffect(() => {
    onBusyChange.current = props.onBusyChange
  })

  /** One place for "a checkout is being sent": the lock, the slow-answer sentence, and telling the list. */
  const setBusy = (busy: boolean) => {
    submitting.current = busy
    setLoading(busy)
    setSlow(false)
    if (slowTimer.current) clearTimeout(slowTimer.current)
    slowTimer.current = busy ? setTimeout(() => setSlow(true), CHECKOUT_SLOW_MS) : null
    onBusyChange.current?.(busy)
  }

  useEffect(
    () => () => {
      if (slowTimer.current) clearTimeout(slowTimer.current)
    },
    [],
  )

  // Back from Stripe in the browser's cache: the form is shown again as it was left, not stuck on "redirecting".
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      submitting.current = false
      setLoading(false)
      setSlow(false)
      onBusyChange.current?.(false)
    }
    window.addEventListener("pageshow", onShow)
    return () => window.removeEventListener("pageshow", onShow)
  }, [])

  const total = formatCents(lineTotalCents(unitPriceCents, quantity), currencyLocale)
  const guestCount = guestCountFor(quantity)
  const emailShown = quantity > 1

  const fieldMessage = (error: FieldError): string => {
    if (error.kind === "local") return t(`error_${error.code}`)
    return te.has(error.key) ? te(error.key) : te("VALIDATION")
  }
  const errorText = (key: string): string => (te.has(key) ? te(key) : te("UPSTREAM"))

  const focusAfterRender = (id: string | null) => {
    requestAnimationFrame(() => {
      const el = id ? document.getElementById(id) : null
      ;(el ?? bannerRef.current)?.focus()
    })
  }

  const onQuantity = (next: number) => {
    const value = clampQuantity(next, maxQty)
    setQuantity(value)
    setErrors({})
    setBanner(null)
    props.onQuantityChange?.(value)
    if (props.syncUrl) {
      const url = new URL(window.location.href)
      url.searchParams.set("qty", String(value))
      window.history.replaceState(window.history.state, "", url)
    }
  }

  const onGuest = (index: number, field: keyof GuestDraft, value: string) =>
    setGuests((prev) => prev.map((g, i) => (i === index ? { ...g, [field]: value } : g)))

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting.current || soldOut) return
    const email = effectiveBuyerEmail(quantity, buyerEmail)
    const found = validateBooking({ quantity, buyerEmail: email, guests })
    if (Object.keys(found).length > 0) {
      setErrors(found)
      setBanner({ text: t("error_summary") })
      focusAfterRender(fieldKeyToId(Object.keys(found)[0] ?? ""))
      return
    }
    setBusy(true)
    setErrors({})
    setBanner(null)
    const outcome = await submitCheckout(
      buildCheckoutBody({ courseId, sessionId, quantity, buyerEmail: email, guests, locale }),
    )
    if (outcome.kind === "redirect") {
      window.location.assign(outcome.url)
      return
    }
    setBusy(false)
    if (outcome.kind === "sold_out") {
      const next = applyAvailability({ maxQty, quantity, soldOut }, outcome.available)
      setMaxQty(next.state.maxQty)
      setQuantity(next.state.quantity)
      setSoldOut(next.state.soldOut)
      if (next.notice.kind === "sold_out") {
        setBanner({ text: t("sold_out_message") })
      } else {
        const count = next.notice.count
        setBanner({ text: count === 1 ? t("seats_left_message_one") : t("seats_left_message_other", { count }) })
      }
      props.onAvailability?.(next.state.maxQty)
      focusAfterRender(null)
    } else if (outcome.kind === "fields") {
      setErrors(outcome.fields)
      setBanner({ text: outcome.globalKey ? errorText(outcome.globalKey) : t("error_summary") })
      focusAfterRender(Object.keys(outcome.fields).length ? fieldKeyToId(Object.keys(outcome.fields)[0] ?? "") : null)
    } else {
      setBanner({ text: errorText(outcome.key) })
      focusAfterRender(null)
    }
  }

  const locked = loading || soldOut
  const label = loading
    ? t("paying")
    : isOnline
      ? t("buy")
      : t("book_places", { count: quantity })

  return (
    <form onSubmit={onSubmit} method="post" noValidate className="cls-form" data-booking-form data-ready={ready ? "" : undefined}>
      <div id="booking-alert" ref={bannerRef} tabIndex={-1} role="alert" aria-live="assertive" className="cls-alert">
        {banner ? (
          <p className="cls-banner error">{banner.text}</p>
        ) : soldOut ? (
          <p className="cls-banner">{t("sold_out_message")}</p>
        ) : null}
      </div>
      {slow ? (
        <p role="status" className="cls-banner" data-slow>
          {t("slow_message")}
        </p>
      ) : null}

      {isOnline ? null : (
        <SeatPicker
          max={maxQty}
          value={quantity}
          disabled={locked}
          unitPriceCents={unitPriceCents}
          currencyLocale={currencyLocale}
          onChange={onQuantity}
        />
      )}

      {emailShown ? (
        <div className="cls-field">
          <Label htmlFor="buyer-email">{t("email_label")}</Label>
          <Input
            id="buyer-email"
            name="email"
            type="email"
            autoComplete="email"
            className="h-12"
            value={buyerEmail}
            disabled={locked}
            required
            invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "buyer-email-error" : "buyer-email-hint"}
            onChange={(e) => setBuyerEmail(e.target.value)}
          />
          <p id="buyer-email-hint" className="cls-hint">{t("email_required")}</p>
          {errors.email ? (
            <p id="buyer-email-error" className="cls-error">{fieldMessage(errors.email)}</p>
          ) : null}
        </div>
      ) : null}

      {guestCount > 0 ? (
        <div className="cls-guests">
          <p className="cls-hint">{t("guests_intro")}</p>
          {guests.slice(0, guestCount).map((guest, i) => (
            <GuestFields
              key={i}
              index={i}
              value={guest}
              errors={errors}
              disabled={locked}
              fieldMessage={fieldMessage}
              onChange={onGuest}
            />
          ))}
        </div>
      ) : null}

      <div className="cls-send">
        <button type="submit" className="cls-submit" disabled={soldOut || loading || !ready} aria-busy={loading}>
          <span>{label}</span>
          {loading ? null : <span aria-live="polite">{total}</span>}
        </button>
        {props.taxNote ? <p className="cls-note">{props.taxNote}</p> : null}
        <p className="cls-note">{isOnline ? t("redirect_note_online") : t("redirect_note", { minutes: holdMinutes })}</p>
      </div>
    </form>
  )
}

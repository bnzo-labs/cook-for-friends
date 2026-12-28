"use client"

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FormField } from "@/components/portal/FormField"
import { Link } from "@/i18n/navigation"
import { formatMoney } from "@/lib/storefront/format"
import { cn } from "@/lib/utils"
import type { Locale } from "@/i18n/locales"
import type { LatestOrderState } from "@/modules/desserts"
import type { ValidLine } from "./cart"
import {
  RETURN_FLAG,
  REFRESH_CODES,
  buildBody,
  daysOf,
  defaultMethod,
  effectiveDate,
  effectiveWindow,
  errorCode,
  isFreshFlag,
  markLeaving,
  missingForMinimum,
  refusalOf,
  validate,
  type CheckoutSchedule,
  type FieldErrors,
  type FieldName,
  type MessageKey,
  type Method,
} from "./checkout-form"
import { formatCalendarDate, formatClock } from "./dates"

export interface CartCheckoutProps {
  chargeTaxes: boolean
  locale: Locale
  /** Lines that can be sold now, with prices from the server. */
  lines: readonly ValidLine[]
  /** Integer CAD cents. */
  subtotal: number
  /** True when ordering is open, the cart has lines and none of them is unavailable. */
  canContinue: boolean
  /** Dates, windows and fees from the server. Null while ordering is closed. */
  schedule: CheckoutSchedule | null
  /** State of the newest order of this browser's cart cookie, read on the server. */
  latest: LatestOrderState
}

const noop = () => () => {}

const controlClass = cn(
  "h-11 w-full min-w-0 rounded-control border border-border bg-surface px-3 text-base text-fg",
  "hover:border-fg-subtle",
  "focus-visible:border-focus focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
  "aria-invalid:border-danger aria-invalid:focus-visible:outline-danger",
)

/**
 * The checkout form of the dessert cart: pickup or delivery, date, window, contact details,
 * then the Stripe page. Only ids and quantities are sent; the server prices the order.
 * Nothing typed here is kept in browser storage or put in the address.
 */
export function CartCheckout(props: CartCheckoutProps) {
  const { lines, canContinue, schedule, latest } = props
  const t = useTranslations("storefront.desserts")
  const [startNew, setStartNew] = useState(false)
  const active = canContinue && schedule !== null
  // The newest order is already paid: don't offer the form until the customer chooses a new order.
  const paid = active && latest.state === "paid" && !startNew
  return (
    <div
      data-cart-checkout
      data-can-continue={canContinue}
      data-line-count={lines.length}
      data-latest-order={latest.state}
      className={cn(
        // On wide screens it sits under the cart items, in the wide column; the summary stays in the side one.
        active ? "min-w-0 rounded-card border border-border bg-surface p-6 shadow-card lg:col-start-1 lg:row-start-2" : "hidden",
      )}
    >
      {paid ? (
        <section aria-labelledby="dessert-co-paid" data-co-already-paid className="flex flex-col items-start gap-3">
          <h2 id="dessert-co-paid" className="font-display text-lg font-semibold text-fg">
            {t("co_paid_title")}
          </h2>
          <p className="text-sm text-fg">{t("co_paid_body")}</p>
          {latest.sessionId ? (
            <Link
              href={{ pathname: "/desserts/thank-you", query: { session_id: latest.sessionId } }}
              data-co-paid-link
              className="text-sm font-medium text-primary underline underline-offset-4"
            >
              {t("co_paid_link")}
            </Link>
          ) : null}
          <Button type="button" variant="secondary" data-co-new-order onClick={() => setStartNew(true)}>
            {t("co_paid_new")}
          </Button>
        </section>
      ) : canContinue && schedule ? (
        <CheckoutForm {...props} schedule={schedule} />
      ) : null}
    </div>
  )
}

function CheckoutForm({
  chargeTaxes,
  locale,
  lines,
  subtotal,
  schedule,
  latest,
}: CartCheckoutProps & { schedule: CheckoutSchedule }) {
  const t = useTranslations("storefront.desserts")
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const generalRef = useRef<HTMLParagraphElement>(null)
  const minimumRef = useRef<HTMLParagraphElement>(null)
  // A ref blocks a second request before React re-renders the disabled button.
  const submitting = useRef(false)
  // False on the server and during hydration, so the button can't submit natively before React is ready.
  const ready = useSyncExternalStore(noop, () => true, () => false)
  const [picked, setPicked] = useState<Method>(defaultMethod(schedule) ?? "pickup")
  const [date, setDate] = useState("")
  const [windowKey, setWindowKey] = useState("")
  const [text, setText] = useState({ name: "", email: "", phone: "", address: "", postalCode: "" })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [general, setGeneral] = useState<MessageKey | null>(null)
  const [minimumError, setMinimumError] = useState(false)
  const [outside, setOutside] = useState(false)
  const [sending, setSending] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  const [status, setStatus] = useState("")
  const [attempt, setAttempt] = useState(0)

  // A method with no date can't be chosen: fall back to the other one.
  const other: Method = picked === "pickup" ? "delivery" : "pickup"
  const method = daysOf(schedule, picked).length ? picked : other
  const days = daysOf(schedule, method)
  const hasPickup = schedule.pickup.length > 0
  const hasDelivery = schedule.delivery.length > 0
  // Dates and windows only count while the server still offers them.
  const chosenDate = effectiveDate(days, date)
  const chosenWindow = effectiveWindow(days, chosenDate, windowKey)
  const windows = days.find((d) => d.date === chosenDate)?.windows ?? []
  const delivery = method === "delivery"
  const money = (cents: number) => formatMoney(cents, locale)
  const missing = missingForMinimum(subtotal, schedule.minimumOrder)

  // Back from Stripe: tell the customer, and fetch the dates again (their own pending reservation
  // is left out of the counts on the server, so the window they had is still offered).
  useEffect(() => {
    const consume = () => {
      let fresh = false
      try {
        fresh = isFreshFlag(window.sessionStorage.getItem(RETURN_FLAG), Date.now())
        window.sessionStorage.removeItem(RETURN_FLAG)
      } catch {
        // Storage refused: no notice.
      }
      if (fresh) setCancelled(true)
      return fresh
    }
    consume()
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      submitting.current = false
      setSending(false)
      consume()
      router.refresh()
    }
    window.addEventListener("pageshow", onShow)
    return () => window.removeEventListener("pageshow", onShow)
  }, [router])

  useEffect(() => {
    if (attempt === 0) return
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    ;(first ?? minimumRef.current ?? generalRef.current)?.focus()
  }, [attempt])

  const fieldError = (name: FieldName) => {
    const key = errors[name]
    return key ? t(key, { minimum: money(schedule.minimumOrder) }) : undefined
  }
  const clear = (name: FieldName) => {
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e))
    if (name === "postalCode") setOutside(false)
  }
  const onText = (name: keyof typeof text, field: FieldName) => (event: { target: { value: string } }) => {
    setText((s) => ({ ...s, [name]: event.target.value }))
    clear(field)
  }

  function chooseMethod(next: Method) {
    setPicked(next)
    setOutside(false)
    setErrors((e) => ({ ...e, address: undefined, postalCode: undefined }))
    setStatus(t("co_dates_count", { count: daysOf(schedule, next).length }))
  }

  function fail(code: string | null, networkFailed = false) {
    const refusal = networkFailed ? { slot: "general" as const, key: "co_err_network" as const } : refusalOf(code)
    setErrors(refusal.slot === "general" || refusal.slot === "minimum" ? {} : { [refusal.slot]: refusal.key })
    setGeneral(refusal.slot === "general" ? refusal.key : null)
    setMinimumError(refusal.slot === "minimum")
    setOutside(code === "OUTSIDE_DELIVERY_AREA")
    if (code?.startsWith("WINDOW_")) setWindowKey("")
    if (code && REFRESH_CODES.has(code)) {
      setStatus(t("co_dates_refreshed"))
      router.refresh()
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const values = { method, date: chosenDate, windowKey: chosenWindow, ...text }
    const found = validate(values)
    setGeneral(null)
    setMinimumError(false)
    setCancelled(false)
    if (missing > 0 || Object.keys(found).length > 0) {
      // Under the minimum nothing else can go through: send the focus to the minimum message.
      setErrors(missing > 0 ? {} : found)
      setAttempt((n) => n + 1)
      return
    }
    submitting.current = true
    setSending(true)
    setErrors({})
    setOutside(false)
    try {
      const res = await fetch("/api/dessert-checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildBody(locale, values, lines.map((l) => l.line))),
      })
      const json: unknown = await res.json().catch(() => null)
      const url = (json as { data?: { checkoutUrl?: unknown } } | null)?.data?.checkoutUrl
      if (res.ok && typeof url === "string") {
        markLeaving()
        // Stay in the sending state: the page is leaving. The back button restores it (pageshow).
        window.location.assign(url)
        return
      }
      fail(errorCode(json))
    } catch {
      fail(null, true)
    }
    submitting.current = false
    setSending(false)
    setAttempt((n) => n + 1)
  }

  if (!hasPickup && !hasDelivery) {
    return (
      <p role="status" data-co-no-dates className="rounded-control border border-border bg-surface-muted p-3 text-sm text-fg">
        {t("co_no_dates")}
      </p>
    )
  }

  const hasErrors = Object.values(errors).some(Boolean)
  const windowLabel = (w: (typeof windows)[number]) =>
    w.start && w.end
      ? t("co_window_hours", { label: w.label, start: formatClock(w.start, locale), end: formatClock(w.end, locale) })
      : w.label
  const fee = delivery ? schedule.deliveryFee : 0

  return (
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={onSubmit}
      data-co-form
      data-co-ready={ready}
      aria-labelledby="dessert-co-heading"
      className="flex min-w-0 flex-col gap-5"
    >
      <h2 id="dessert-co-heading" className="font-display text-lg font-semibold text-fg">
        {t("co_heading")}
      </h2>
      <p role="status" aria-live="polite" data-co-status className="sr-only">
        {status}
      </p>
      {/* The browser flag only says the customer just came back; the server says what the order is. */}
      {cancelled && latest.state !== "paid" ? (
        <p
          role="status"
          data-co-cancelled={latest.state}
          className="rounded-control border border-border bg-surface-muted p-3 text-sm font-medium text-fg"
        >
          {t(latest.state === "pending" ? "co_return_pending" : "co_cancelled")}
        </p>
      ) : null}
      <p className="text-sm text-fg-muted">{t("co_required_note")}</p>
      {hasErrors ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {t("co_summary_error")}
        </p>
      ) : null}

      <fieldset className="flex min-w-0 flex-col gap-2" data-co-method>
        <legend className="mb-1 text-sm font-medium text-fg">{t("co_method_legend")}</legend>
        {(["pickup", "delivery"] as const).map((m) => {
          const offered = m === "pickup" ? hasPickup : hasDelivery
          return (
            <div key={m} className="flex flex-col gap-1">
              <label
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-control border px-3 py-2 text-fg",
                  method === m ? "border-primary bg-primary/5" : "border-border",
                  offered ? "cursor-pointer" : "cursor-not-allowed opacity-60",
                )}
              >
                <input
                  type="radio"
                  name="method"
                  value={m}
                  checked={method === m}
                  disabled={!offered}
                  aria-describedby={offered ? undefined : `dessert-co-no-${m}`}
                  onChange={() => chooseMethod(m)}
                  className="size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                />
                <span className="font-medium">{t(m === "pickup" ? "co_method_pickup" : "co_method_delivery")}</span>
              </label>
              {offered ? null : (
                <p id={`dessert-co-no-${m}`} data-co-unavailable={m} className="px-1 text-sm text-fg-muted">
                  {t(m === "pickup" ? "co_no_pickup" : "co_no_delivery")}
                </p>
              )}
            </div>
          )
        })}
      </fieldset>

      {delivery ? (
        <p data-co-delivery-fee className="text-sm text-fg">
          {t("co_delivery_fee", { fee: money(schedule.deliveryFee) })}
        </p>
      ) : (
        <div data-co-pickup className="flex flex-col gap-1 text-sm text-fg">
          <p data-co-pickup-address className="break-words">
            {t("co_pickup_address", { address: schedule.pickupAddress })}
          </p>
          <p>{t("co_pickup_nofee")}</p>
        </div>
      )}

      <FormField
        id="dessert-co-date"
        label={t("co_date")}
        help={t("co_dates_count", { count: days.length })}
        error={fieldError("date")}
      >
        {(c) => (
          <select
            {...c}
            name="date"
            value={chosenDate}
            onChange={(e) => {
              setDate(e.target.value)
              setWindowKey("")
              clear("date")
              clear("window")
            }}
            className={controlClass}
          >
            <option value="">{t("co_date_placeholder")}</option>
            {days.map((d) => (
              <option key={d.date} value={d.date}>
                {formatCalendarDate(d.date, locale)}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField id="dessert-co-window" label={t("co_window")} error={fieldError("window")}>
        {(c) => (
          <select
            {...c}
            name="window"
            value={chosenWindow}
            onChange={(e) => {
              setWindowKey(e.target.value)
              clear("window")
            }}
            className={controlClass}
          >
            <option value="">{t("co_window_placeholder")}</option>
            {windows.map((w) => (
              <option key={w.key} value={w.key}>
                {windowLabel(w)}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField id="dessert-co-name" label={t("co_name")} error={fieldError("name")}>
        {(c) => (
          <Input {...c} name="name" autoComplete="name" required maxLength={200} value={text.name} onChange={onText("name", "name")} />
        )}
      </FormField>
      <FormField id="dessert-co-email" label={t("co_email")} error={fieldError("email")}>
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
            value={text.email}
            onChange={onText("email", "email")}
          />
        )}
      </FormField>
      <FormField id="dessert-co-phone" label={t("co_phone")} error={fieldError("phone")}>
        {(c) => (
          <Input
            {...c}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            maxLength={64}
            value={text.phone}
            onChange={onText("phone", "phone")}
          />
        )}
      </FormField>

      {delivery ? (
        <>
          <FormField id="dessert-co-address" label={t("co_address")} error={fieldError("address")}>
            {(c) => (
              <Input
                {...c}
                name="address"
                autoComplete="street-address"
                required
                maxLength={500}
                value={text.address}
                onChange={onText("address", "address")}
              />
            )}
          </FormField>
          <FormField
            id="dessert-co-postal"
            label={t("co_postal")}
            help={t("co_postal_help")}
            error={fieldError("postalCode")}
          >
            {(c) => (
              <Input
                {...c}
                name="postalCode"
                autoComplete="postal-code"
                autoCapitalize="characters"
                required
                maxLength={7}
                value={text.postalCode}
                onChange={onText("postalCode", "postalCode")}
              />
            )}
          </FormField>
          {outside && hasPickup ? (
            <Button
              type="button"
              variant="secondary"
              data-co-switch-pickup
              className="self-start"
              onClick={() => {
                chooseMethod("pickup")
                requestAnimationFrame(() =>
                  formRef.current?.querySelector<HTMLElement>('input[name="method"][value="pickup"]')?.focus(),
                )
              }}
            >
              {t("co_switch_pickup")}
            </Button>
          ) : null}
        </>
      ) : null}

      <section aria-labelledby="dessert-co-sum" data-co-summary className="flex flex-col gap-2 border-t border-border pt-4">
        <h3 id="dessert-co-sum" className="text-sm font-medium text-fg">
          {t("co_sum_title")}
        </h3>
        <dl className="flex flex-col gap-1 text-sm text-fg">
          <div className="flex items-baseline justify-between gap-3">
            <dt>{t("subtotal")}</dt>
            <dd className="tabular-nums" data-co-subtotal>{money(subtotal)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt>{t(delivery ? "co_sum_delivery" : "co_sum_pickup")}</dt>
            <dd className="tabular-nums" data-co-fee>{fee ? money(fee) : t("co_sum_nofee")}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 font-semibold">
            <dt>{t(chargeTaxes ? "co_sum_total" : "cf_total")}</dt>
            <dd className="tabular-nums" data-co-total>{money(subtotal + fee)}</dd>
          </div>
        </dl>
        {chargeTaxes && <p className="text-sm text-fg-muted" data-co-taxes>{t("co_taxes_note")}</p>}
        <p className="text-sm text-fg-muted" data-co-refund>
          {t("co_refund_rule", { hours: schedule.refundNoticeHours })}
        </p>
      </section>

      {missing > 0 || minimumError ? (
        <p
          ref={minimumRef}
          id="dessert-co-minimum"
          tabIndex={-1}
          role={minimumError ? "alert" : "status"}
          data-co-minimum
          className="rounded-control border border-danger px-3 py-2 text-sm font-medium text-danger focus:outline-none"
        >
          {missing > 0
            ? t("co_minimum", { minimum: money(schedule.minimumOrder), missing: money(missing) })
            : t("co_err_minimum", { minimum: money(schedule.minimumOrder) })}
        </p>
      ) : null}
      {general ? (
        <p
          ref={generalRef}
          tabIndex={-1}
          role="alert"
          data-co-general={general}
          className="rounded-control border border-danger px-3 py-2 text-sm font-medium text-danger focus:outline-none"
        >
          {t(general)}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        variant="cta"
        loading={sending}
        disabled={!ready}
        aria-disabled={missing > 0 || undefined}
        aria-describedby={missing > 0 ? "dessert-co-minimum" : undefined}
        // The shared style ignores the pointer on aria-disabled. Here a press must lead to the minimum message.
        className="aria-disabled:pointer-events-auto aria-disabled:cursor-not-allowed"
        data-co-submit
      >
        {sending ? t("co_paying") : t("co_pay")}
      </Button>
    </form>
  )
}

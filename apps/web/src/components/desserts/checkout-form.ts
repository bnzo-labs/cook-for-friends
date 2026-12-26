/**
 * Dessert checkout form logic. Pure functions, no browser access, so they are easy to test.
 * Prices are never sent: the server calculates everything from ids and quantities.
 */

export type Method = "pickup" | "delivery"
export type FieldName = "date" | "window" | "name" | "email" | "phone" | "address" | "postalCode"

export interface CheckoutWindow {
  key: string
  label: string
  /** Only present when the owner shows hours. */
  start?: string
  end?: string
}
export interface CheckoutDay {
  date: string
  windows: readonly CheckoutWindow[]
}
/** What the cart page gets from the server, already in the page language. */
export interface CheckoutSchedule {
  pickupAddress: string
  /** Integer CAD cents. */
  deliveryFee: number
  /** Integer CAD cents. */
  minimumOrder: number
  refundNoticeHours: number
  pickup: readonly CheckoutDay[]
  delivery: readonly CheckoutDay[]
}

export interface FormValues {
  method: Method
  date: string
  windowKey: string
  name: string
  email: string
  phone: string
  address: string
  postalCode: string
}

/** A message key under `storefront.desserts`. */
export type MessageKey = `co_err_${string}`
export type FieldErrors = Partial<Record<FieldName, MessageKey>>

/** Where a server refusal is shown. `minimum` is the minimum-order line, `general` sits by the button. */
export type Slot = FieldName | "minimum" | "general"

/** One message for every error code in `docs/CONTRACT.md` (`POST /api/dessert-checkout`). */
export const SERVER_ERRORS: Readonly<Record<string, { slot: Slot; key: MessageKey }>> = {
  VALIDATION: { slot: "general", key: "co_err_validation" },
  ADDRESS_REQUIRED: { slot: "address", key: "co_err_address" },
  INVALID_POSTAL_CODE: { slot: "postalCode", key: "co_err_postal" },
  ORDERING_CLOSED: { slot: "general", key: "co_err_closed" },
  DESSERT_UNAVAILABLE: { slot: "general", key: "co_err_dessert" },
  VARIANT_UNAVAILABLE: { slot: "general", key: "co_err_variant" },
  FLAVOUR_UNAVAILABLE: { slot: "general", key: "co_err_flavour" },
  WINDOW_CLOSED: { slot: "window", key: "co_err_window_closed" },
  WINDOW_FULL: { slot: "window", key: "co_err_window_full" },
  WINDOW_TOO_EARLY: { slot: "window", key: "co_err_window_early" },
  UNDER_MINIMUM: { slot: "minimum", key: "co_err_minimum" },
  OUTSIDE_DELIVERY_AREA: { slot: "postalCode", key: "co_err_outside" },
  RATE_LIMITED: { slot: "general", key: "co_err_rate" },
  SESSION_UNAVAILABLE: { slot: "general", key: "co_err_session" },
}

/** Codes after which the dates, or the catalogue, may have changed and must be fetched again. */
export const REFRESH_CODES: ReadonlySet<string> = new Set([
  "WINDOW_CLOSED",
  "WINDOW_FULL",
  "WINDOW_TOO_EARLY",
  "DESSERT_UNAVAILABLE",
  "VARIANT_UNAVAILABLE",
  "FLAVOUR_UNAVAILABLE",
  "ORDERING_CLOSED",
])

export function refusalOf(code: string | null): { slot: Slot; key: MessageKey } {
  return (code && SERVER_ERRORS[code]) || { slot: "general", key: "co_err_generic" }
}

/** Reads `{ ok: false, error: { code } }`. Anything else gives null. */
export function errorCode(json: unknown): string | null {
  if (typeof json !== "object" || json === null) return null
  const error = (json as { error?: unknown }).error
  if (typeof error !== "object" || error === null) return null
  const code = (error as { code?: unknown }).code
  return typeof code === "string" ? code : null
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Client-side checks, in DOM order of the fields. The server decides everything else. */
export function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {}
  const empty = (v: string) => v.trim() === ""
  if (empty(values.date)) errors.date = "co_err_date"
  if (empty(values.windowKey)) errors.window = "co_err_window"
  if (empty(values.name)) errors.name = "co_err_required"
  if (empty(values.email)) errors.email = "co_err_required"
  else if (!EMAIL.test(values.email.trim())) errors.email = "co_err_email"
  if (empty(values.phone)) errors.phone = "co_err_required"
  if (values.method === "delivery") {
    if (empty(values.address)) errors.address = "co_err_required"
    if (empty(values.postalCode)) errors.postalCode = "co_err_required"
  }
  return errors
}

export interface BodyLine {
  dessertId: number
  variantId: string
  quantity: number
}

/** The JSON for `POST /api/dessert-checkout`. Ids and quantities only. */
export function buildBody(locale: "fr" | "en", values: FormValues, lines: readonly BodyLine[]) {
  const delivery = values.method === "delivery"
  return {
    locale,
    name: values.name.trim(),
    email: values.email.trim(),
    phone: values.phone.trim(),
    method: values.method,
    date: values.date,
    windowKey: values.windowKey,
    ...(delivery && { address: values.address.trim(), postalCode: values.postalCode.trim() }),
    lines: lines.map(({ dessertId, variantId, quantity }) => ({ dessertId, variantId, quantity })),
  }
}

/** Cents still missing to reach the minimum order, or 0. */
export const missingForMinimum = (subtotal: number, minimum: number) => Math.max(0, minimum - subtotal)

export function daysOf(schedule: CheckoutSchedule, method: Method): readonly CheckoutDay[] {
  return method === "pickup" ? schedule.pickup : schedule.delivery
}

/** The method to start on: pickup when it has dates, else delivery, else null (no form). */
export function defaultMethod(schedule: CheckoutSchedule): Method | null {
  if (schedule.pickup.length) return "pickup"
  if (schedule.delivery.length) return "delivery"
  return null
}

/** Keeps a chosen date only while the server still offers it. */
export function effectiveDate(days: readonly CheckoutDay[], date: string): string {
  return days.some((d) => d.date === date) ? date : ""
}

export function effectiveWindow(days: readonly CheckoutDay[], date: string, key: string): string {
  return days.find((d) => d.date === date)?.windows.some((w) => w.key === key) ? key : ""
}

/** Browser flag set just before leaving for Stripe. It holds a time, nothing personal. */
export const RETURN_FLAG = "cff.dessert-checkout.v1"
export const RETURN_FLAG_MAX_AGE_MS = 3 * 3600_000
/** Called just before the browser leaves for Stripe. Storage may be refused: then there is no flag. */
export function markLeaving(): void {
  try {
    window.sessionStorage.setItem(RETURN_FLAG, String(Date.now()))
  } catch {
    // Without storage the cart just won't say "cancelled" on return.
  }
}
export const isFreshFlag = (raw: string | null, now: number) => {
  const at = Number(raw)
  return Number.isFinite(at) && at > 0 && now - at >= 0 && now - at < RETURN_FLAG_MAX_AGE_MS
}

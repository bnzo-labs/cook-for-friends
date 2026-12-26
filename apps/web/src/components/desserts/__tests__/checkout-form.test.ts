import { describe, expect, it } from "vitest"
import en from "../../../i18n/messages/en.json"
import fr from "../../../i18n/messages/fr.json"
import {
  REFRESH_CODES,
  SERVER_ERRORS,
  buildBody,
  defaultMethod,
  effectiveDate,
  effectiveWindow,
  errorCode,
  isFreshFlag,
  missingForMinimum,
  refusalOf,
  validate,
  type CheckoutSchedule,
  type FormValues,
} from "../checkout-form"

const values: FormValues = {
  method: "pickup",
  date: "2027-02-01",
  windowKey: "am",
  name: " Ana ",
  email: "ana@example.com",
  phone: "514 555 0100",
  address: "",
  postalCode: "",
}
const day = { date: "2027-02-01", windows: [{ key: "am", label: "Morning" }] }
const schedule = (pickup: CheckoutSchedule["pickup"], delivery: CheckoutSchedule["delivery"]): CheckoutSchedule => ({
  pickupAddress: "1 Rue Test",
  deliveryFee: 800,
  minimumOrder: 3000,
  refundNoticeHours: 48,
  pickup,
  delivery,
})

// Every code listed in docs/CONTRACT.md for POST /api/dessert-checkout.
const CONTRACT_CODES = [
  "VALIDATION",
  "ADDRESS_REQUIRED",
  "INVALID_POSTAL_CODE",
  "ORDERING_CLOSED",
  "DESSERT_UNAVAILABLE",
  "VARIANT_UNAVAILABLE",
  "FLAVOUR_UNAVAILABLE",
  "WINDOW_CLOSED",
  "WINDOW_FULL",
  "WINDOW_TOO_EARLY",
  "UNDER_MINIMUM",
  "OUTSIDE_DELIVERY_AREA",
  "RATE_LIMITED",
  "SESSION_UNAVAILABLE",
]

describe("error codes", () => {
  it("gives every contract code its own message in FR and EN", () => {
    const keys = CONTRACT_CODES.map((code) => SERVER_ERRORS[code]?.key)
    expect(keys.every(Boolean)).toBe(true)
    expect(new Set(keys).size).toBe(CONTRACT_CODES.length)
    for (const key of keys) {
      expect(en.storefront.desserts).toHaveProperty(key!)
      expect(fr.storefront.desserts).toHaveProperty(key!)
    }
  })
  it("falls back to a general message for an unknown code or none", () => {
    expect(refusalOf("WHATEVER")).toEqual({ slot: "general", key: "co_err_generic" })
    expect(refusalOf(null).slot).toBe("general")
  })
  it("refreshes the dates for the window codes", () => {
    for (const code of ["WINDOW_FULL", "WINDOW_CLOSED", "WINDOW_TOO_EARLY"]) expect(REFRESH_CODES.has(code)).toBe(true)
    expect(REFRESH_CODES.has("OUTSIDE_DELIVERY_AREA")).toBe(false)
  })
  it("reads the code from the error envelope", () => {
    expect(errorCode({ ok: false, error: { code: "WINDOW_FULL" } })).toBe("WINDOW_FULL")
    expect(errorCode(null)).toBeNull()
    expect(errorCode({ error: "x" })).toBeNull()
  })
})

describe("validate", () => {
  it("accepts a complete pickup order", () => {
    expect(validate(values)).toEqual({})
  })
  it("requires date, window and contact details", () => {
    const errors = validate({ ...values, date: "", windowKey: "", name: " ", email: "", phone: "" })
    expect(Object.keys(errors)).toEqual(["date", "window", "name", "email", "phone"])
  })
  it("rejects a malformed email", () => {
    expect(validate({ ...values, email: "ana@" }).email).toBe("co_err_email")
  })
  it("asks for address and postal code only for delivery", () => {
    expect(validate({ ...values, method: "delivery" })).toMatchObject({
      address: "co_err_required",
      postalCode: "co_err_required",
    })
  })
})

describe("buildBody", () => {
  it("sends ids and quantities, trimmed, and no price", () => {
    const body = buildBody("fr", values, [{ dessertId: 1, variantId: "v", quantity: 2, ...{ price: 3500 } } as never])
    expect(body).toEqual({
      locale: "fr",
      name: "Ana",
      email: "ana@example.com",
      phone: "514 555 0100",
      method: "pickup",
      date: "2027-02-01",
      windowKey: "am",
      lines: [{ dessertId: 1, variantId: "v", quantity: 2 }],
    })
  })
  it("adds the address only for delivery", () => {
    const body = buildBody("en", { ...values, method: "delivery", address: " 5 Rue X ", postalCode: " H2X 1Y4 " }, [])
    expect(body).toMatchObject({ address: "5 Rue X", postalCode: "H2X 1Y4" })
  })
})

describe("schedule helpers", () => {
  it("starts on pickup, else delivery, else nothing", () => {
    expect(defaultMethod(schedule([day], [day]))).toBe("pickup")
    expect(defaultMethod(schedule([], [day]))).toBe("delivery")
    expect(defaultMethod(schedule([], []))).toBeNull()
  })
  it("drops a date or window the server no longer offers", () => {
    expect(effectiveDate([day], "2027-02-01")).toBe("2027-02-01")
    expect(effectiveDate([day], "2027-02-02")).toBe("")
    expect(effectiveWindow([day], "2027-02-01", "am")).toBe("am")
    expect(effectiveWindow([day], "2027-02-01", "pm")).toBe("")
    expect(effectiveWindow([day], "", "am")).toBe("")
  })
  it("computes what is missing for the minimum", () => {
    expect(missingForMinimum(2500, 3000)).toBe(500)
    expect(missingForMinimum(3500, 3000)).toBe(0)
  })
})

describe("return flag", () => {
  it("is fresh for a few hours and ignores junk", () => {
    const now = 10_000_000_000
    expect(isFreshFlag(String(now - 60_000), now)).toBe(true)
    expect(isFreshFlag(String(now - 4 * 3600_000), now)).toBe(false)
    expect(isFreshFlag(null, now)).toBe(false)
    expect(isFreshFlag("abc", now)).toBe(false)
  })
})

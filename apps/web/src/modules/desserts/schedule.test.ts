import { expect, it } from "vitest"
import type { DessertSetting, Dessert } from "@/payload-types"
import { checkDays, checkWindows, defaults, prepareSettings, validateInteger } from "./collections/settings"
import { availableDates, inDeliveryArea } from "./schedule"
import { publicSettings, publicDessert } from "./view"

const settings: DessertSetting = {
  id: 1,
  orderingOpen: true,
  pickupDays: ["4", "5", "6", "0"],
  deliveryDays: ["4", "5", "6", "0"],
  deliveryWindows: defaults("delivery", "en"),
  pickupWindows: defaults("pickup", "en"),
  deliveryFee: 1000,
  minimumOrder: 0,
  noticeHours: 0,
  ordersPerWindow: 10,
  horizonDays: 7,
  refundNoticeHours: 48,
  pickupAddress: "Address to be confirmed",
}
const now = new Date("2026-03-05T04:30:00Z") // Wednesday 23:30

it("offers Thursday through Sunday and includes the last local day", () => {
  const dates = (horizonDays: number) =>
    availableDates({ ...settings, horizonDays }, {}, now).delivery.map((d) => d.date)
  expect(dates(7)).toEqual(["2026-03-05", "2026-03-06", "2026-03-07", "2026-03-08"])
  expect(dates(1)).toEqual(["2026-03-05"])
  expect(dates(0)).toEqual([])
})

it("applies notice across midnight, skips closures and separates methods", () => {
  const result = availableDates(
    { ...settings, noticeHours: 10, closedDates: ["2026-03-06"], pickupDays: ["6"] },
    {},
    now,
  )
  expect(result.delivery[0]?.windows.map((w) => w.key)).toEqual(["afternoon"])
  expect(result.delivery[1]?.date).toBe("2026-03-07")
  expect(result.pickup[0]?.date).toBe("2026-03-07")
})

it.each([
  ["2026-03-06T13:00Z", "2026-03-08"],
  ["2026-10-30T14:00Z", "2026-11-01"],
])("uses elapsed hours across clock changes from %s", (at, date) => {
  const first = (ms: number) =>
    availableDates({ ...settings, noticeHours: 48 }, {}, new Date(Date.parse(at) + ms)).delivery[0]
  expect(first(0)?.date).toBe(date)
  expect(first(0)?.windows[0]?.key).toBe("morning")
  expect(first(1)?.windows[0]?.key).toBe("afternoon")
})

it("skips nonexistent times and uses the first repeated hour", () => {
  const offer = (start: string, time: string) =>
    availableDates(
      { ...settings, horizonDays: 0, deliveryWindows: [{ start, end: "04:00", key: "early", label: "Early" }] },
      {},
      new Date(time),
    ).delivery
  expect(offer("02:30", "2026-03-08T06:00Z")).toEqual([])
  expect(offer("01:30", "2026-11-01T05:30Z")).toHaveLength(1)
  expect(offer("01:30", "2026-11-01T05:31Z")).toHaveLength(0)
})

it("isolates counts by method, date and key and accepts an empty limit", () => {
  const booked = { delivery: { "2026-03-05": { morning: 10 } } }
  const config = { ...settings, pickupWindows: settings.deliveryWindows }
  const { pickup, delivery } = availableDates(config, booked, now)
  expect(delivery[0]?.windows).toHaveLength(1)
  expect(delivery[1]?.windows).toHaveLength(2)
  expect(pickup[0]?.windows).toHaveLength(2)
  expect(availableDates({ ...config, ordersPerWindow: null }, booked, now).delivery[0]?.windows).toHaveLength(2)
})

it("projects only open settings, respects hidden hours and reports earliest dates", () => {
  expect(publicSettings({ ...settings, orderingOpen: false }, {}, now)).toEqual({
    orderingOpen: false,
    earliest: { pickup: null, delivery: null },
  })
  const result = publicSettings({ ...settings, dessertTaxCategory: "internal", pickupDays: ["5"] }, {}, now)
  expect(result.earliest).toEqual({ pickup: "2026-03-06", delivery: "2026-03-05" })
  expect(result.orderingOpen && result.delivery[0]?.windows[0]).toEqual({ key: "morning", label: "Morning" })
  expect(result).not.toHaveProperty("dessertTaxCategory")
})

it("filters drafts, unavailable flavours and variants", () => {
  const flavour = { id: 1, name: "Chocolate", active: true, updatedAt: "", createdAt: "" }
  const doc: Dessert = {
    id: 1,
    title: "Cake",
    slug: "cake",
    description: "Cake",
    status: "published",
    updatedAt: "",
    createdAt: "",
    variants: [
      { flavour, price: 100, active: true },
      { flavour, price: 200, active: false },
      { flavour: { ...flavour, active: false }, price: 300, active: true },
    ],
  }
  expect(publicDessert(doc)?.variants.map((v) => v.price)).toEqual([100])
  expect(publicDessert({ ...doc, status: "draft" })).toBeNull()
  expect(publicDessert({ ...doc, variants: doc.variants.slice(1) })).toBeNull()
})

it("matches nonempty postal prefixes regardless of spaces or case", () => {
  expect(inDeliveryArea(" h2x 1a1 ", ["G", "H 2X"])).toBe(true)
  expect(inDeliveryArea("G1A 1A1", [" ", "H"])).toBe(false)
})

it("reports invalid hours and overlaps at the affected row and accepts touching windows", () => {
  const rows = defaults("delivery", "en")
  const check = (start: string) =>
    checkWindows("deliveryWindows", [rows[0]!, { ...rows[1]!, start }]).map((e) => e.path)
  expect(check("11:59")).toEqual(["deliveryWindows.1.start"])
  expect(check("12:00")).toEqual([])
  expect(check("17:01")).toEqual(["deliveryWindows.1.end"])
  expect(check("12:60")).toContain("deliveryWindows.1.start")
})

it("requires each method to have a day when ordering opens", () => {
  for (const path of ["pickupDays", "deliveryDays"]) {
    expect(checkDays(path, [], false)).toEqual([])
    expect(checkDays(path, [], true)).toMatchObject([{ path }])
    expect(checkDays(path, ["0"], true)).toEqual([])
    expect(checkDays(path, ["7"], true)).toMatchObject([{ path }])
  }
})

it("converts dollar edits and refuses negative fees or a partial update opening an empty schedule", () => {
  expect(prepareSettings({ deliveryFeeDollars: "12,50", minimumOrderDollars: "15" }, settings)).toEqual({
    deliveryFee: 1250,
    minimumOrder: 1500,
  })
  expect(() => prepareSettings({ deliveryFeeDollars: "-1" }, settings)).toThrow()
  expect(() =>
    prepareSettings({ orderingOpen: true }, { ...settings, orderingOpen: false, pickupDays: [] }),
  ).toThrow()
})

it.each([365, 8760, 1000])("accepts whole numbers through %i inclusive", (max) => {
  const validate = validateInteger(max, false)
  expect(validate(0)).toBe(true)
  expect(validate(max)).toBe(true)
  for (const value of [max + 1, -1, 0.5, null]) expect(validate(value)).toContain(String(max))
  expect(validateInteger(max, true)(null)).toBe(true)
})

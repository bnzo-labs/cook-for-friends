import { test, expect, type Page, type TestInfo } from "./fixtures"
import AxeBuilder from "@axe-core/playwright"
import { randomBytes, createHash } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import en from "../src/i18n/messages/en.json"
import fr from "../src/i18n/messages/fr.json"
import { getTestPayload, uid } from "../test/integration"
import { stubHostedCheckoutPage, useUniqueClientIp } from "../test/e2e-stripe/checkout"
import { SERVER_ERRORS } from "../src/components/desserts/checkout-form"

/**
 * W5-15 dessert checkout form and confirmation page (FR + EN). Needs the CI database (one dessert,
 * Marquesa, in two flavours at $35). Stripe is never reached: in signed-events mode the app talks to the
 * local fake Stripe and the hosted page is a stand-in, so paying on Stripe, the real redirect back from
 * Stripe and the payment event are NOT exercised here. Confirmation pages are tested by writing the order
 * in the database (paid, pending, refunded) and opening the success address with the cart cookie.
 * The settings are changed for the run and restored. CI runs one worker: don't enable `fullyParallel`.
 * Screenshots (form: pickup, delivery, errors; confirmations: paid, pending, refunded; at 390 and 1440 px)
 * go to the Playwright report and, with W515_SCREENSHOTS=1, to e2e/__screenshots__/w5-15.
 */

type Loc = "fr" | "en"
const MESSAGES = { fr, en }
const CART: Record<Loc, string> = { fr: "/fr/desserts/panier", en: "/en/desserts/cart" }
const THANKS: Record<Loc, string> = { fr: "/fr/desserts/merci", en: "/en/desserts/thank-you" }
const STORAGE_KEY = "cff.dessert-cart.v1"
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]
const WIDTHS = [390, 1440]
const SHOT_DIR = path.join(process.cwd(), "e2e", "__screenshots__", "w5-15")
const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000"
const money = (cents: number, locale: Loc) =>
  new Intl.NumberFormat(locale === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency: "CAD" }).format(cents / 100)

async function capture(page: Page, info: TestInfo, label: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    const result = await new AxeBuilder({ page }).withTags(TAGS).analyze()
    const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    expect(bad.map((v) => `${v.id}: ${v.nodes[0]?.html}`), `axe ${label} @${width}`).toEqual([])
    const body = await page.screenshot({ fullPage: true })
    await info.attach(`${label}-${width}`, { body, contentType: "image/png" })
    if (process.env.W515_SCREENSHOTS === "1") {
      await mkdir(SHOT_DIR, { recursive: true })
      await writeFile(path.join(SHOT_DIR, `${label}-${width}.png`), body)
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 })
}

async function noSidewaysScroll(page: Page, label: string) {
  await page.setViewportSize({ width: 320, height: 800 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `sideways scroll at 320 px on ${label}`).toBeLessThanOrEqual(0)
  await page.setViewportSize({ width: 1280, height: 900 })
}

const SETTINGS = "dessert-settings" as const
const PATCH = {
  orderingOpen: true,
  notifyEmail: "orders@example.org",
  ordersPerWindow: null as number | null,
  pickupDays: ["0", "1", "2", "3", "4", "5", "6"],
  deliveryDays: ["0", "1", "2", "3", "4", "5", "6"],
  noticeHours: 1,
  horizonDays: 14,
  deliveryFee: 800,
  minimumOrder: 0,
  refundNoticeHours: 48,
  closedDates: [] as string[],
}
type Patch = Partial<typeof PATCH>

/** Calendar dates from yesterday to 16 days ahead (UTC counter, wide enough for any timezone and the 14-day horizon). */
function nearbyDates(weekday?: number) {
  const out: string[] = []
  for (let i = -1; i <= 16; i++) {
    const d = new Date(Date.now() + i * 86_400_000)
    if (weekday === undefined || d.getUTCDay() === weekday) out.push(d.toISOString().slice(0, 10))
  }
  return out
}

/** Applies settings for the run and puts the previous values back afterwards. */
async function useSettings(over: Patch = {}) {
  const payload = await getTestPayload()
  const before = (await payload.findGlobal({ slug: SETTINGS, depth: 0 })) as unknown as Record<string, unknown>
  const keys = Object.keys(PATCH)
  await payload.updateGlobal({ slug: SETTINGS, data: { ...PATCH, ...over } as never })
  return async () => {
    await payload.updateGlobal({
      slug: SETTINGS,
      data: Object.fromEntries(keys.map((k) => [k, before[k] ?? null])) as never,
    })
  }
}

async function dessertLine() {
  const payload = await getTestPayload()
  const dessert = (
    await payload.find({ collection: "desserts", where: { slug: { equals: "marquesa" } }, locale: "fr", limit: 1 })
  ).docs[0]!
  return { dessertId: dessert.id, variantId: dessert.variants[0]!.id, quantity: 1, name: "Marquesa" }
}

/** Puts one Marquesa in the dessert cart and opens the cart in the language. */
async function openCart(page: Page, locale: Loc, quantity = 1) {
  const line = { ...(await dessertLine()), quantity }
  await page.goto(`/${locale}/desserts`)
  await page.evaluate(([key, v]) => window.localStorage.setItem(key!, v!), [STORAGE_KEY, JSON.stringify({ v: 1, lines: [line] })])
  await page.goto(CART[locale])
  await expect(page.locator("[data-co-submit]")).toBeEnabled()
}

const fieldError = (page: Page, id: string) => page.locator(`#dessert-co-${id}-error`)

/** Picks the first date and its first window. */
async function chooseSlot(page: Page) {
  const date = page.locator("#dessert-co-date")
  const value = await date.locator("option:not([value=''])").first().getAttribute("value")
  await date.selectOption(value!)
  const key = await page.locator("#dessert-co-window option:not([value=''])").first().getAttribute("value")
  await page.locator("#dessert-co-window").selectOption(key!)
  return { date: value!, key: key! }
}

async function fillContact(page: Page, email: string) {
  await page.locator("#dessert-co-name").fill("Test Buyer")
  await page.locator("#dessert-co-email").fill(email)
  await page.locator("#dessert-co-phone").fill("514 555 0100")
}

async function fillDelivery(page: Page, postal: string) {
  await page.locator("#dessert-co-address").fill("123 Rue Test")
  await page.locator("#dessert-co-postal").fill(postal)
}

async function removeOrders(email: string) {
  const payload = await getTestPayload()
  await payload.delete({ collection: "dessert-orders", where: { email: { equals: email } } })
}

for (const locale of ["fr", "en"] as const) {
  const m = MESSAGES[locale].storefront.desserts

  test.describe(`dessert checkout form ${locale}`, () => {
    let restore: () => Promise<void>
    test.beforeAll(async () => {
      restore = await useSettings()
    })
    test.afterAll(async () => {
      await restore()
    })
    test.beforeEach(async ({ page }) => {
      await useUniqueClientIp(page)
      await stubHostedCheckoutPage(page)
    })

    test("pickup: address and no fee, required fields, focus on the first error, then Stripe", async ({ page }, info) => {
      const email = `${uid()}@example.org`
      try {
        await openCart(page, locale)
        await expect(page.locator("[data-co-pickup-address]")).toContainText("onfirm")
        await expect(page.locator("[data-co-fee]")).toHaveText(m.co_sum_nofee)
        await expect(page.locator("[data-co-delivery-fee]")).toHaveCount(0)
        await expect(page.locator("#dessert-co-address")).toHaveCount(0)
        await expect(page.locator("[data-co-taxes]")).toHaveText(m.co_taxes_note)
        await expect(page.locator("[data-co-refund]")).toContainText("48")
        await noSidewaysScroll(page, `${locale} checkout`)
        await capture(page, info, `${locale}-form-pickup`)

        // Empty submit: every required field says so, focus goes to the first one, nothing is sent.
        let sent = 0
        page.on("request", (r) => r.url().includes("/api/dessert-checkout") && sent++)
        await page.locator("[data-co-submit]").click()
        await expect(page.locator("#dessert-co-date")).toBeFocused()
        await expect(fieldError(page, "date")).toHaveText(m.co_err_date)
        await expect(fieldError(page, "window")).toHaveText(m.co_err_window)
        for (const id of ["name", "email", "phone"]) await expect(fieldError(page, id)).toHaveText(m.co_err_required)
        expect(sent).toBe(0)
        await capture(page, info, `${locale}-form-errors`)

        await page.locator("#dessert-co-email").fill("nope")
        await chooseSlot(page)
        await page.locator("#dessert-co-name").fill("Test Buyer")
        await page.locator("#dessert-co-phone").fill("514 555 0100")
        await page.locator("[data-co-submit]").click()
        await expect(fieldError(page, "email")).toHaveText(m.co_err_email)
        await expect(page.locator("#dessert-co-email")).toBeFocused()
        // Nothing typed is lost.
        await expect(page.locator("#dessert-co-name")).toHaveValue("Test Buyer")

        await page.locator("#dessert-co-email").fill(email)
        const request = page.waitForRequest((r) => r.url().includes("/api/dessert-checkout"))
        await page.locator("[data-co-submit]").click()
        const body = (await request).postData() ?? ""
        // Ids and quantities only: no price goes to the server.
        expect(JSON.parse(body).lines[0]).toEqual({ dessertId: expect.any(Number), variantId: expect.any(String), quantity: 1 })
        expect(body).not.toMatch(/price|3500|total/i)
        await page.waitForURL(/\/c\/pay\//, { timeout: 45_000, waitUntil: "commit" })

        const payload = await getTestPayload()
        const order = (await payload.find({ collection: "dessert-orders", where: { email: { equals: email } }, limit: 1 })).docs[0]
        expect(order).toMatchObject({ method: "pickup", status: "pending", deliveryFee: 0, total: 3500, locale })
      } finally {
        await removeOrders(email)
      }
    })

    test("coming back from Stripe keeps the cart, says no payment was made and still offers the reserved window", async ({ page, browser }) => {
      const email = `${uid()}@example.org`
      const restoreOne = await useSettings({ ordersPerWindow: 1 })
      try {
        await openCart(page, locale)
        await fillContact(page, email)
        const slot = await chooseSlot(page)
        await page.locator("[data-co-submit]").click()
        await page.waitForURL(/\/c\/pay\//, { timeout: 45_000, waitUntil: "commit" })

        await page.goBack()
        await expect(page.locator("[data-co-cancelled]")).toHaveText(m.co_cancelled)
        await expect(page.locator("[data-co-submit]")).toBeEnabled()
        await expect(page.locator("[data-cart-line]")).toHaveCount(1)

        // The customer's own pending reservation holds the only place, yet their page still offers it.
        await page.reload()
        await expect(page.locator(`#dessert-co-date option[value='${slot.date}']`)).toHaveCount(1)
        await page.locator("#dessert-co-date").selectOption(slot.date)
        await expect(page.locator(`#dessert-co-window option[value='${slot.key}']`)).toHaveCount(1)

        // Someone else doesn't see it: it's taken for them.
        const other = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.77" } })
        try {
          const op = await other.newPage()
          await openCart(op, locale)
          await expect(op.locator(`#dessert-co-date option[value='${slot.date}']`)).toHaveCount(0)
        } finally {
          await other.close()
        }

        // And the checkout accepts the same window again for the same customer.
        await fillContact(page, email)
        await page.locator("#dessert-co-date").selectOption(slot.date)
        await page.locator("#dessert-co-window").selectOption(slot.key)
        await page.locator("[data-co-submit]").click()
        await page.waitForURL(/\/c\/pay\//, { timeout: 45_000, waitUntil: "commit" })
      } finally {
        await restoreOne()
        await removeOrders(email)
      }
    })

    test("delivery: address, postal code and the fee; a refused postal code offers pickup", async ({ page }, info) => {
      const email = `${uid()}@example.org`
      try {
        await openCart(page, locale)
        await page.getByRole("radio", { name: m.co_method_delivery }).check()
        await expect(page.locator("[data-co-delivery-fee]")).toContainText(money(800, locale))
        await expect(page.locator("[data-co-pickup]")).toHaveCount(0)
        await expect(page.locator("[data-co-fee]")).toHaveText(money(800, locale))
        await expect(page.locator("[data-co-total]")).toHaveText(money(4300, locale))
        await noSidewaysScroll(page, `${locale} delivery`)
        await capture(page, info, `${locale}-form-delivery`)

        await fillContact(page, email)
        await chooseSlot(page)
        await page.locator("[data-co-submit]").click()
        await expect(fieldError(page, "address")).toHaveText(m.co_err_required)
        await expect(fieldError(page, "postal")).toHaveText(m.co_err_required)

        // Not a full postal code: the server says so next to the field.
        await fillDelivery(page, "ZZZ")
        await page.locator("[data-co-submit]").click()
        await expect(fieldError(page, "postal")).toHaveText(m.co_err_postal)
        await expect(page.locator("#dessert-co-postal")).toBeFocused()

        // Outside the area.
        await page.locator("#dessert-co-postal").fill("J4K 1A1")
        await page.locator("[data-co-submit]").click()
        await expect(fieldError(page, "postal")).toHaveText(m.co_err_outside)
        await expect(page.locator("#dessert-co-postal")).toHaveValue("J4K 1A1")
        await capture(page, info, `${locale}-form-delivery-refused`)
        await page.locator("[data-co-switch-pickup]").click()
        await expect(page.getByRole("radio", { name: m.co_method_pickup })).toBeChecked()
        await expect(page.locator("#dessert-co-address")).toHaveCount(0)
        await expect(page.locator("#dessert-co-name")).toHaveValue("Test Buyer")

        // A postal code inside the area goes through, with the fee.
        await page.getByRole("radio", { name: m.co_method_delivery }).check()
        await chooseSlot(page)
        await fillDelivery(page, "H2X 1Y4")
        await page.locator("[data-co-submit]").click()
        await page.waitForURL(/\/c\/pay\//, { timeout: 45_000, waitUntil: "commit" })
        const payload = await getTestPayload()
        const order = (await payload.find({ collection: "dessert-orders", where: { email: { equals: email } }, limit: 1 })).docs[0]
        expect(order).toMatchObject({ method: "delivery", deliveryFee: 800, total: 4300, postalCode: "H2X 1Y4" })
      } finally {
        await removeOrders(email)
      }
    })

    test("a window that filled up is refused next to its field, the dates refresh and nothing typed is lost", async ({ page }) => {
      const email = `${uid()}@example.org`
      const other = `${uid()}@example.org`
      const restoreOne = await useSettings({ ordersPerWindow: 1 })
      try {
        await openCart(page, locale)
        await fillContact(page, email)
        const slot = await chooseSlot(page)
        // Someone else takes the last place after this page was loaded.
        const payload = await getTestPayload()
        await payload.create({
          collection: "dessert-orders",
          data: {
            number: uid(), cartToken: createHash("sha256").update(uid()).digest("hex"), status: "paid",
            reservedUntil: new Date(Date.now() + 1800000).toISOString(), name: "Other", email: other, phone: "1234567",
            locale, method: "pickup", date: slot.date, window: { key: slot.key, label: "x", start: "10:00", end: "17:00" },
            lines: [{ dessertId: 1, variantId: uid(), name: "Pie", flavour: "Apple", quantity: 1, unitPrice: 3500 }],
            total: 3500, taxGst: 0, taxQst: 0, deliveryFee: 0, stripeCheckoutSessionId: "cs_test_" + uid(),
          } as never,
        })
        await page.locator("[data-co-submit]").click()
        await expect(fieldError(page, "window")).toHaveText(m.co_err_window_full)
        await expect(page.locator("#dessert-co-window")).toBeFocused()
        await expect(page.locator("#dessert-co-window")).toHaveValue("")
        await expect(page.locator(`#dessert-co-date option[value='${slot.date}']`)).toHaveCount(0)
        await expect(page.locator("#dessert-co-email")).toHaveValue(email)
        // Another date can be chosen and goes through.
        await chooseSlot(page)
        await page.locator("[data-co-submit]").click()
        await page.waitForURL(/\/c\/pay\//, { timeout: 45_000, waitUntil: "commit" })
      } finally {
        await restoreOne()
        await removeOrders(email)
        await removeOrders(other)
      }
    })

    test("every error code of the checkout has its own message, next to its field or line", async ({ page }) => {
      await openCart(page, locale)
      await page.getByRole("radio", { name: m.co_method_delivery }).check()
      await fillContact(page, "codes@example.org")
      await fillDelivery(page, "H2X 1Y4")
      const fieldId: Record<string, string> = { postalCode: "postal", window: "window", address: "address" }
      const seen = new Set<string>()
      for (const [code, { slot, key }] of Object.entries(SERVER_ERRORS)) {
        await page.route("**/api/dessert-checkout", (route) =>
          route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code } }) }),
        )
        await chooseSlot(page)
        await page.locator("[data-co-submit]").click()
        const text = (m as unknown as Record<string, string>)[key]!
        const place =
          slot === "minimum"
            ? page.locator("[data-co-minimum]")
            : slot === "general"
              ? page.locator("[data-co-general]")
              : fieldError(page, fieldId[slot] ?? slot)
        await expect(place, code).toContainText(text.split("{")[0]!.slice(0, 40))
        seen.add(key)
        await page.unroute("**/api/dessert-checkout")
      }
      expect(seen.size).toBe(Object.keys(SERVER_ERRORS).length)
      await expect(page.locator("[data-co-switch-pickup]")).toHaveCount(0)
    })

    test("a double click sends one request", async ({ page }) => {
      await openCart(page, locale)
      await fillContact(page, "double@example.org")
      await chooseSlot(page)
      let sent = 0
      await page.route("**/api/dessert-checkout", async (route) => {
        sent++
        await new Promise((r) => setTimeout(r, 600))
        await route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "SESSION_UNAVAILABLE" } }) })
      })
      await page.locator("[data-co-submit]").dblclick()
      await expect(page.locator("[data-co-general]")).toHaveText(m.co_err_session)
      expect(sent).toBe(1)
      // The failure leaves a usable form.
      await expect(page.locator("[data-co-submit]")).toBeEnabled()
    })

    test("nothing typed is kept in browser storage or the address bar", async ({ page }) => {
      const email = `${uid()}@example.org`
      await openCart(page, locale)
      await fillContact(page, email)
      await chooseSlot(page)
      await page.route("**/api/dessert-checkout", (route) =>
        route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "WINDOW_FULL" } }) }),
      )
      await page.locator("[data-co-submit]").click()
      await expect(fieldError(page, "window")).toBeVisible()
      expect(page.url()).not.toMatch(/Test|example|514|\?/)
      const stored = await page.evaluate(() => JSON.stringify({ ...window.localStorage }) + JSON.stringify({ ...window.sessionStorage }))
      expect(stored).not.toMatch(/Test Buyer|example\.org|514 555/)
      expect(await page.locator("form[data-co-form]").getAttribute("method")).toBe("post")
    })
  })

  test.describe(`dessert checkout limits ${locale}`, () => {
    test("an order under the minimum says how much is missing and a method with no dates can't be chosen", async ({ page }) => {
      const restore = await useSettings({ minimumOrder: 10000, deliveryDays: ["3"], closedDates: nearbyDates(3) })
      try {
        await useUniqueClientIp(page)
        await openCart(page, locale)
        await expect(page.locator("[data-co-minimum]")).toContainText(money(6500, locale).replace(/\s/g, " "))
        await expect(page.locator("[data-co-submit]")).toHaveAttribute("aria-disabled", "true")
        await expect(page.getByRole("radio", { name: m.co_method_delivery })).toBeDisabled()
        await expect(page.locator("[data-co-unavailable='delivery']")).toHaveText(m.co_no_delivery)
        await noSidewaysScroll(page, `${locale} minimum`)
      } finally {
        await restore()
      }
    })

    test("with no date at all the form isn't shown and the page says why", async ({ page }) => {
      const restore = await useSettings({ closedDates: nearbyDates() })
      try {
        await page.goto(`/${locale}/desserts`)
        const line = await dessertLine()
        await page.evaluate(([key, v]) => window.localStorage.setItem(key!, v!), [STORAGE_KEY, JSON.stringify({ v: 1, lines: [line] })])
        await page.goto(CART[locale])
        await expect(page.locator("[data-co-no-dates]")).toHaveText(m.co_no_dates)
        await expect(page.locator("[data-co-form]")).toHaveCount(0)
      } finally {
        await restore()
      }
    })
  })
}

// --- Confirmation page -----------------------------------------------------------------------

const token = () => randomBytes(32).toString("base64url")
const digest = (t: string) => createHash("sha256").update(t).digest("hex")

async function makeOrder(over: Record<string, unknown>, cartToken: string) {
  const payload = await getTestPayload()
  const session = "cs_test_" + uid()
  const email = `${uid()}@example.org`
  const doc = await payload.create({
    collection: "dessert-orders",
    data: {
      number: "CFF-D-" + uid().slice(0, 6), cartToken: digest(cartToken), stripeCheckoutSessionId: session,
      status: "paid", reservedUntil: new Date(Date.now() + 1800000).toISOString(), name: "Test Buyer", email, phone: "5145550100",
      locale: "en", method: "pickup", date: "2099-01-04", window: { key: "pickup", label: "Pickup", start: "10:00", end: "17:00" },
      pickupAddress: "1 Test Street",
      lines: [{ dessertId: 1, variantId: uid(), name: "Marquesa", flavour: "Chocolate", quantity: 2, unitPrice: 3500 }],
      total: 7350, taxGst: 350, taxQst: 0, deliveryFee: 0,
      ...over,
    } as never,
  })
  return { doc, session, email }
}

const useCookie = (page: Page, value: string) =>
  page.context().addCookies([{ name: "cff_cart", value, url: new URL("/", BASE).toString() }])

async function cartWithOneLine(page: Page, locale: Loc) {
  const line = await dessertLine()
  await page.goto(`/${locale}/desserts`)
  await page.evaluate(([key, v]) => window.localStorage.setItem(key!, v!), [STORAGE_KEY, JSON.stringify({ v: 1, lines: [line] })])
}
const cartKept = (page: Page) => page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)

for (const locale of ["fr", "en"] as const) {
  const m = MESSAGES[locale].storefront.desserts

  test.describe(`dessert confirmation ${locale}`, () => {
    test("paid: details in the page language, a confirmation email promised, the cart emptied, never cached or indexed", async ({ page }, info) => {
      const mine = token()
      const { doc, session, email } = await makeOrder({}, mine)
      try {
        await useCookie(page, mine)
        await cartWithOneLine(page, locale)
        const response = await page.goto(`${THANKS[locale]}?session_id=${session}`)
        expect(response?.headers()["cache-control"]).toMatch(/no-store|no-cache|private/)
        await expect(page.locator("meta[name='robots']")).toHaveAttribute("content", /noindex/)
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(m.cf_heading_paid)
        await expect(page.locator("[data-confirmation-email]")).toHaveText(m.cf_paid_body.replace("{email}", email))
        await expect(page.locator("[data-order-number]")).toContainText(doc.number!)
        await expect(page.locator("[data-order-lines]")).toContainText("Marquesa")
        await expect(page.locator("[data-order-subtotal]")).toHaveText(money(7000, locale))
        await expect(page.locator("[data-order-tax]")).toHaveText(money(350, locale))
        await expect(page.locator("[data-order-total]")).toHaveText(money(7350, locale))
        await expect(page.locator("[data-order-date]")).toContainText(locale === "fr" ? "janvier" : "January")
        await expect(page.locator("[data-order-address]")).toHaveText("1 Test Street")
        await expect(page.locator("[data-order-window]")).toContainText("Pickup")
        // Paid: the dessert cart is emptied.
        await expect.poll(() => cartKept(page)).toBeNull()
        await noSidewaysScroll(page, `${locale} paid`)
        await capture(page, info, `${locale}-confirmation-paid`)
      } finally {
        const payload = await getTestPayload()
        await payload.delete({ collection: "dessert-orders", id: doc.id })
      }
    })

    test("a session id alone, or with another browser's cookie, shows a general thank-you and no personal data", async ({ page }) => {
      const mine = token()
      const { doc, session, email } = await makeOrder({}, mine)
      try {
        await cartWithOneLine(page, locale)
        for (const cookie of [null, token()]) {
          await page.context().clearCookies()
          if (cookie) await useCookie(page, cookie)
          await page.goto(`${THANKS[locale]}?session_id=${session}`)
          await expect(page.getByRole("heading", { level: 1 })).toHaveText(m.cf_heading_general)
          await expect(page.locator("[data-confirmation]")).toHaveAttribute("data-confirmation", "general")
          const html = await page.content()
          expect(html).not.toContain(email)
          expect(html).not.toContain(doc.number!)
          expect(html).not.toContain("1 Test Street")
          await expect(page.locator("[data-confirmation-order]")).toHaveCount(0)
          await expect(page.locator("[data-confirmation-email]")).toHaveCount(0)
          // The cart isn't touched when nothing is shown.
          expect(await cartKept(page)).not.toBeNull()
        }
        await page.goto(THANKS[locale])
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(m.cf_heading_general)
      } finally {
        const payload = await getTestPayload()
        await payload.delete({ collection: "dessert-orders", id: doc.id })
      }
    })

    test("pending: says the payment is being confirmed, promises no email, updates by itself, then the order is shown paid", async ({ page }, info) => {
      const mine = token()
      const { doc, session } = await makeOrder({ status: "pending", total: 7000, taxGst: 0 }, mine)
      const payload = await getTestPayload()
      try {
        await useCookie(page, mine)
        await cartWithOneLine(page, locale)
        await page.goto(`${THANKS[locale]}?session_id=${session}`)
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(m.cf_heading_pending)
        await expect(page.locator("[data-confirmation-pending]")).toContainText(m.cf_pending_body)
        await expect(page.locator("[data-confirmation-email]")).toHaveCount(0)
        await expect(page.locator("[data-order-tax]")).toHaveText(m.cf_taxes_pending)
        await expect(page.locator("[data-order-total]")).toHaveText(money(7000, locale))
        // Not paid yet: the cart stays.
        expect(await cartKept(page)).not.toBeNull()
        await noSidewaysScroll(page, `${locale} pending`)
        await capture(page, info, `${locale}-confirmation-pending`)

        await payload.update({ collection: "dessert-orders", id: doc.id, data: { status: "paid", taxGst: 350, total: 7350 } as never })
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(m.cf_heading_paid, { timeout: 15_000 })
        await expect(page.locator("[data-order-total]")).toHaveText(money(7350, locale))
        await expect.poll(() => cartKept(page)).toBeNull()
      } finally {
        await payload.delete({ collection: "dessert-orders", id: doc.id })
      }
    })

    test("pending for too long: stops updating and says what to do", async ({ page }) => {
      const mine = token()
      const { doc, session } = await makeOrder({ status: "pending" }, mine)
      try {
        await useCookie(page, mine)
        await page.clock.install()
        await page.goto(`${THANKS[locale]}?session_id=${session}`)
        const pending = page.locator("[data-confirmation-pending]")
        await expect(pending).toBeVisible()
        await expect
          .poll(
            async () => {
              await page.clock.runFor(4100)
              return pending.getAttribute("data-confirmation-pending")
            },
            { timeout: 30_000, intervals: [250] },
          )
          .toBe("slow")
        await expect(pending).toContainText(m.cf_pending_slow)
        await expect(page.locator("[data-confirmation-email]")).toHaveCount(0)
      } finally {
        const payload = await getTestPayload()
        await payload.delete({ collection: "dessert-orders", id: doc.id })
      }
    })

    test("refunded: says the window filled up and the money is returned, never that the order is confirmed", async ({ page }, info) => {
      const mine = token()
      const { doc, session } = await makeOrder({ status: "refunded" }, mine)
      try {
        await useCookie(page, mine)
        await cartWithOneLine(page, locale)
        await page.goto(`${THANKS[locale]}?session_id=${session}`)
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(m.cf_heading_refunded)
        await expect(page.getByRole("main")).toContainText(m.cf_refunded_body)
        await expect(page.locator("[data-confirmation-email]")).toHaveCount(0)
        await expect(page.getByRole("main")).not.toContainText(m.cf_heading_paid)
        // Not paid: the cart stays.
        expect(await cartKept(page)).not.toBeNull()
        await noSidewaysScroll(page, `${locale} refunded`)
        await capture(page, info, `${locale}-confirmation-refunded`)
      } finally {
        const payload = await getTestPayload()
        await payload.delete({ collection: "dessert-orders", id: doc.id })
      }
    })
  })
}

test.describe("routes", () => {
  test("the confirmation address is the same in both languages' paths Stripe returns to", async ({ page }) => {
    for (const locale of ["fr", "en"] as const) {
      const response = await page.goto(`${THANKS[locale]}?session_id=cs_test_unknown`)
      expect(response?.status()).toBe(200)
    }
  })
})

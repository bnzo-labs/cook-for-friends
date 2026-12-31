import AxeBuilder from "@axe-core/playwright"
import type { Payload } from "payload"

import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, makePaidOrder, mintLoginToken } from "../test/portal-fixtures"
import {
  completePayment, expectSuccessPage, fillBooking, openCartFromCourse, startCheckout,
  stubHostedCheckoutPage, useUniqueClientIp, type Guest,
} from "../test/e2e-stripe/checkout"
import { customerByEmail, enrollmentsOf, waitOrder } from "../test/e2e-stripe/db"
import { deliver, fakeRefunds, fakeSession, invoiceFinalizedPayload, paymentIntentOf } from "../test/e2e-stripe/events"
import { archiveStripeProducts, createSession, seedPurchaseWorld, type PurchaseWorld } from "../test/e2e-stripe/fixtures"
import { isLive, logMode } from "../test/e2e-stripe/mode"
import { expect, test, type Page } from "./fixtures"

/**
 * W6-07b: the whole in-person journey (book three places, pay, sign in, see the class, download the receipt,
 * cancel one guest, see the freed place), the guest's own view, and the pictures of the account pages.
 * Same throwaway-database contract as the other portal tests. Pictures land in test-results/w6-07b/.
 */
test.skip(!process.env.TEST_DATABASE_URL, "needs the throwaway CI DB branch")

type Loc = "fr" | "en"
const LOCALES: Loc[] = ["fr", "en"]
const run = uid()

const P = {
  verify: { fr: "/fr/connexion/verifier", en: "/en/auth/verify" },
  account: { fr: "/fr/compte", en: "/en/account" },
  receipts: { fr: "/fr/compte/recus", en: "/en/account/receipts" },
  profile: { fr: "/fr/compte/profil", en: "/en/account/profile" },
  course: { fr: "/fr/cours", en: "/en/courses" },
  login: { fr: "/fr/connexion", en: "/en/auth/login" },
  success: { fr: "/fr/commande/merci", en: "/en/checkout/success" },
  remove: { fr: "/fr/liste-attente/retrait", en: "/en/waitlist/remove" },
} as const
const T = {
  fr: { you: "Vous", cancelled: "Annulée", places: "3 places", account: "Voir mes cours réservés" },
  en: { you: "You", cancelled: "Cancelled", places: "3 seats", account: "See my booked classes" },
} as const

let payload: Payload
let w: PurchaseWorld
const sessions = {} as Record<Loc, number>

test.beforeAll(async () => {
  test.setTimeout(240_000)
  payload = await getTestPayload()
  w = await seedPurchaseWorld(payload)
  sessions.fr = w.sessionA.id
  sessions.en = (await createSession(payload, w.inPerson.id, 4)).id
})
test.afterAll(async () => {
  if (w) await archiveStripeProducts(payload, [w.inPerson.id, w.online.id, w.otherOnline.id])
})
test.beforeEach(({}, info) => logMode(info))

async function signIn(page: Page, customerId: number, locale: Loc, next?: string) {
  const token = await mintLoginToken(payload, customerId, next)
  await page.goto(`${P.verify[locale]}?token=${token}`)
  await page.locator("[data-verify-submit]").click()
  await page.waitForURL((u) => !u.pathname.includes("verifier") && !u.pathname.includes("verify"))
}

async function noSidewaysScroll(page: Page, label = "") {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `sideways scroll ${label}`).toBeLessThanOrEqual(0)
}

async function axe(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()
  const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
  expect(bad.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
}

for (const locale of LOCALES) {
  const t = T[locale]
  test.describe(`journey ${locale}`, () => {
    test.describe.configure({ mode: "serial" })
    const buyerEmail = `e2e+j07b-${locale}-${run}@example.test`
    const guests: Guest[] = [
      { firstName: "Ana", lastName: "Uno", email: `e2e+j07b-a-${locale}-${run}@example.test` },
      { firstName: "Bo", lastName: "Dos", email: `e2e+j07b-b-${locale}-${run}@example.test` },
    ]
    const state: { checkout?: string; orderId?: number; orderNumber?: string; pdfUrl?: string | null; next?: string | null } = {}
    const publicClass = () => `${P.course[locale]}/${locale === "fr" ? w.inPerson.slugFr : w.inPerson.slugEn}`

    test("book three places, pay, and the page after payment leads to the account", async ({ page, request }) => {
      test.setTimeout(240_000)
      await useUniqueClientIp(page)
      await stubHostedCheckoutPage(page)
      await openCartFromCourse(page, locale, locale === "fr" ? w.inPerson.slugFr : w.inPerson.slugEn, sessions[locale])
      await fillBooking(page, { quantity: 3, email: buyerEmail, guests })
      const started = await startCheckout(page, locale)
      state.checkout = started.sessionId
      const paid = await completePayment(page, request, started, { email: buyerEmail, name: "Bea Buyer" })
      if (paid.delivery) expect(paid.delivery.outcome).toBe("applied")
      await expectSuccessPage(page, locale)

      const order = await waitOrder(payload, started.sessionId)
      state.orderId = Number(order.id)
      state.orderNumber = order.number
      await expect.poll(async () => (await enrollmentsOf(payload, order.id)).length, { timeout: 60_000 }).toBe(3)

      // The main button stays; the quieter link to the account sits under it.
      const main = page.getByRole("main")
      await expect(main.locator("a.cls-cta")).toHaveAttribute("href", P.course[locale])
      const toAccount = main.locator("[data-after-payment-account]")
      await expect(toAccount).toHaveText(t.account)
      await expect(toAccount).toHaveAttribute("href", P.account[locale])
      // Not signed in yet: the link goes to sign in and remembers where the person was going.
      await toAccount.click()
      await expect(page).toHaveURL(new RegExp(`${P.login[locale]}`), { timeout: 30_000 })
      // The sign-in link in the next test is minted with this exact `next` value.
      state.next = new URL(page.url()).searchParams.get("next")
      expect(state.next).toBe(P.account[locale])

      // Three of the four places are booked: one is left on the public class page.
      await page.goto(publicClass())
      await expect(page.locator(`[data-session-id="${sessions[locale]}"]`)).toHaveAttribute("data-seats-left", "1")
    })

    test("sign in by link, see the class with its two guests, download the receipt", async ({ page, request }) => {
      if (!isLive) {
        const info = await fakeSession(state.checkout!)
        const invoice = invoiceFinalizedPayload(info)
        state.pdfUrl = invoice.pdfUrl
        expect((await deliver(request, invoice.payload)).status).toBe(200)
      }
      await expect
        .poll(async () => (await payload.findByID({ collection: "orders", id: state.orderId!, depth: 0, overrideAccess: true })).invoicePdfUrl ?? null, { timeout: 60_000 })
        .not.toBeNull()

      const buyer = await customerByEmail(payload, buyerEmail)
      await signIn(page, buyer!.id, locale, state.next ?? undefined)

      const row = page.locator("[data-class-row]")
      await expect(row).toHaveCount(1)
      await expect(row.getByRole("heading", { level: 2 })).toHaveText(w.inPerson.title)
      await expect(row.locator("[data-seat-row]")).toHaveCount(3)
      // Each person is on the line of their own enrollment.
      const seats = await enrollmentsOf(payload, state.orderId!)
      const byIndex = (i: number) => row.locator(`[data-seat-row][data-enrollment-id="${seats.find((s) => s.attendeeIndex === i)!.id}"]`)
      await expect(byIndex(0)).toContainText(t.you)
      await expect(byIndex(1)).toContainText("Ana Uno")
      await expect(byIndex(2)).toContainText("Bo Dos")
      await expect(row.locator("[data-cancel-trigger]")).toHaveCount(3)
      // The lines come in the order of the booking: you, Ana, Bo.
      const ids = await row.locator("[data-seat-row]").evaluateAll((els) => els.map((el) => Number(el.getAttribute("data-enrollment-id"))))
      expect(ids).toEqual([0, 1, 2].map((i) => seats.find((s) => s.attendeeIndex === i)!.id))

      await page.goto(P.receipts[locale])
      const order = page.locator(`[data-order-row][data-order-number="${state.orderNumber}"]`)
      await expect(order).toBeVisible()
      await expect(order).toContainText(w.inPerson.title)
      await expect(order).toContainText(t.places)
      await expect(order.locator("[data-order-status]")).toHaveCount(0)
      const link = order.locator("[data-receipt-link]")
      // The name holds the visible words, then says which order.
      await expect(link).toHaveAccessibleName(
        new RegExp(`^${locale === "fr" ? "Télécharger le reçu" : "Download receipt"} ${locale === "fr" ? "de la commande" : "for order"} ${state.orderNumber}$`),
      )
      const box = (await link.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
      const href = (await link.getAttribute("href"))!
      expect(href).toBe(`/api/orders/${state.orderId}/receipt`)
      const download = await page.request.get(href, { maxRedirects: 0 })
      expect(download.status()).toBe(302)
      if (state.pdfUrl) expect(download.headers().location).toBe(state.pdfUrl)
    })

    test("cancel one guest: the line changes and the place is free on the public class page", async ({ page }) => {
      const buyer = await customerByEmail(payload, buyerEmail)
      await signIn(page, buyer!.id, locale, state.next ?? undefined)
      const seats = await enrollmentsOf(payload, state.orderId!)
      const anaSeat = seats.find((s) => s.attendeeIndex === 1)!
      const line = (id: number) => page.locator(`[data-seat-row][data-enrollment-id="${id}"]`)

      await line(anaSeat.id).locator("[data-cancel-trigger]").click()
      const dialog = page.locator("[data-cancel-dialog]")
      await expect(dialog.getByRole("heading")).toContainText("Ana Uno")
      const response = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/api/enrollments/${anaSeat.id}/cancel`))
      await dialog.locator("[data-cancel-confirm]").click()
      expect((await response).status()).toBe(200)
      await expect(dialog).toBeHidden()

      await expect(line(anaSeat.id)).toHaveAttribute("data-status", "cancelled")
      await expect(line(anaSeat.id)).toContainText(t.cancelled)
      await expect(line(anaSeat.id).locator("[data-cancel-trigger]")).toHaveCount(0)
      for (const s of seats.filter((x) => x.id !== anaSeat.id)) {
        await expect(line(s.id)).toHaveAttribute("data-status", "confirmed")
        await expect(line(s.id).locator("[data-cancel-trigger]")).toHaveCount(1)
      }
      if (!isLive) {
        const refunds = await fakeRefunds(paymentIntentOf(state.checkout!))
        expect(refunds).toHaveLength(1)
      }

      // The public class page: 4 places, 3 booked, 1 cancelled: 2 left (it was 1 before).
      await page.goto(publicClass())
      await expect(page.locator(`[data-session-id="${sessions[locale]}"]`)).toHaveAttribute("data-seats-left", "2")
    })

    test("a guest from that order signs in, sees only their own seat and has no cancel button", async ({ page }) => {
      const guest = await customerByEmail(payload, guests[1]!.email)
      await signIn(page, guest!.id, locale, P.account[locale])
      await expect(page.locator("[data-class-row]")).toHaveCount(1)
      const lines = page.locator("[data-seat-row]")
      await expect(lines).toHaveCount(1)
      await expect(lines).toContainText(t.you)
      await expect(page.locator("main")).not.toContainText("Ana Uno")
      await expect(page.locator("main")).not.toContainText(buyerEmail)
      await expect(page.locator("[data-cancel-trigger]")).toHaveCount(0)
      await expect(page.locator('[data-cancel-blocked="NOT_BUYER"]')).toBeVisible()
      await axe(page)
    })
  })
}

// ───────── Pictures and checks of the account pages ─────────

const HOUR = 3_600_000
/** The profile form's own save button (the account menu has a sign-out form too). */
const PROFILE_SAVE = "form:has(#profile-first) button[type=submit]"
type World2 = { statuses: { id: number }; empty: { id: number }; plain: { id: number } }
let w2Promise: Promise<World2> | undefined

/**
 * Customers for the account-page tests and the pictures. Built once per worker, on first use, so a retry or
 * another worker never finds it empty (a `beforeAll` of one describe is not seen by the others).
 */
function world2(): Promise<World2> {
  w2Promise ??= buildWorld2()
  return w2Promise
}
// Filled by `useWorld2`, read by the tests below.
let w2 = {} as World2
function useWorld2() {
  test.beforeEach(async () => {
    test.setTimeout(300_000)
    w2 = await world2()
  })
}

async function buildWorld2(): Promise<World2> {
  {
    const course = await payload.create({
      collection: "courses",
      data: { title: "Pâtes fraîches", slug: `w607b-${uid()}`, format: "in_person", price: 5000, status: "published", _status: "published" },
    })
    const start = new Date(Date.now() + 96 * HOUR)
    const session = await payload.create({
      collection: "sessions",
      data: { course: course.id, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + 3 * HOUR).toISOString(), capacity: 6, status: "scheduled" },
    })
    const customer = await makeNamedCustomer(payload, { firstName: "Rita", lastName: "Receipts" })
    const make = async (hoursAgo: number, over: { quantity?: number; status?: string; pdf?: boolean }) => {
      const order = await makePaidOrder(payload, customer.id, course, {
        quantity: over.quantity ?? 1,
        sessionId: session.id,
        paidAt: new Date(Date.now() - hoursAgo * HOUR),
        ...(over.pdf ? { invoicePdfUrl: "https://pay.example.com/receipt.pdf" } : {}),
      })
      if (over.status) await payload.update({ collection: "orders", id: order.id, data: { status: over.status as "refunded" }, overrideAccess: true })
      return order
    }
    // Newest first: a normal paid order, one whose receipt is not ready, then each other status.
    await make(1, { quantity: 3, pdf: true })
    await make(2, {})
    await make(3, { status: "partially_refunded", quantity: 2, pdf: true })
    await make(4, { status: "refunded", pdf: true })
    await make(5, { status: "cancelled" })
    await make(6, { status: "pending" })
    return {
      statuses: customer,
      empty: await makeNamedCustomer(payload, { locale: "en" }),
      plain: await makeNamedCustomer(payload, { firstName: "Paul", lastName: "Profile" }),
    }
  }
}

test.describe("receipts, profile, after payment and the waitlist link", () => {
  useWorld2()

  for (const locale of LOCALES) {
    test(`receipts ${locale}: newest first, every status in words, 44px download, amounts aligned right`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await signIn(page, w2.statuses.id, locale, P.receipts[locale])
      const rows = page.locator("[data-order-row]")
      // The order list (commerce) only returns paid, refunded and partly refunded orders: the cancelled and the
      // pending one made below must not show, and the other four come newest first.
      await expect(rows).toHaveCount(4)
      const statuses = await rows.evaluateAll((els) => els.map((el) => el.getAttribute("data-status")))
      expect(statuses).toEqual(["paid", "paid", "partially_refunded", "refunded"])
      // A normal paid order has no badge; every other one says its state in words.
      await expect(rows.nth(0).locator("[data-order-status]")).toHaveCount(0)
      const words = locale === "fr" ? ["Remboursée en partie", "Remboursée"] : ["Partially refunded", "Refunded"]
      for (const [i, word] of words.entries()) await expect(rows.nth(i + 2).locator("[data-order-status]")).toHaveText(word)
      // A receipt not ready says so; the order number is there but quiet.
      await expect(rows.nth(1).locator("[data-receipt-pending]")).toHaveText(locale === "fr" ? "Reçu en préparation" : "Receipt being prepared")
      await expect(rows.nth(0)).toContainText(locale === "fr" ? "3 places" : "3 seats")
      const weight = await rows.nth(0).locator(".acc-order-meta").evaluate((el) => Number(getComputedStyle(el).fontWeight))
      expect(weight).toBeLessThan(500)
      for (const link of await page.locator("[data-receipt-link]").all()) {
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
      // Right edges of the amounts line up, and the digits are tabular.
      const rights = await page.locator(".acc-amount").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().right)))
      expect(new Set(rights).size).toBe(1)
      expect(await page.locator(".acc-amount").first().evaluate((el) => getComputedStyle(el).fontVariantNumeric)).toContain("tabular-nums")
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await noSidewaysScroll(page, `receipts ${width}`)
      }
      await axe(page)
    })

    test(`receipts ${locale}: none yet is one sentence and one button`, async ({ page }) => {
      await signIn(page, w2.empty.id, locale, P.receipts[locale])
      const empty = page.locator("[data-empty-state]")
      await expect(empty.locator("p")).toHaveCount(1)
      await expect(empty.getByRole("link")).toHaveAttribute("href", P.course[locale])
      await axe(page)
    })

    test(`profile ${locale}: errors beside their field, focus on the first, nothing typed is lost, one save`, async ({ page }) => {
      await signIn(page, w2.plain.id, locale, P.profile[locale])
      const save = page.locator(PROFILE_SAVE)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "fr" ? "Profil" : "Profile")
      await page.locator("#profile-first").fill("Paulette")
      await page.locator("#profile-phone").fill("call me maybe")
      await page.locator("#profile-dietary").fill("x".repeat(501))
      await save.click()
      await expect(page.locator("#profile-phone")).toHaveAttribute("aria-invalid", "true")
      await expect(page.locator("#profile-dietary")).toHaveAttribute("aria-invalid", "true")
      await expect(page.locator("#profile-phone-error")).toBeVisible()
      await expect(page.locator("#profile-dietary-error")).toBeVisible()
      // The first field with an error holds the focus; everything typed is still there.
      await expect(page.locator("#profile-phone")).toBeFocused()
      await expect(page.locator("#profile-first")).toHaveValue("Paulette")
      await expect(page.locator("#profile-phone")).toHaveValue("call me maybe")
      await expect(page.locator("#profile-dietary")).toHaveValue("x".repeat(501))
      await axe(page)

      // Fixed: a double click saves once and the result is said in words.
      await page.locator("#profile-phone").fill("+1 514 555 0100")
      await page.locator("#profile-dietary").fill("no nuts")
      let saves = 0
      page.on("request", (r) => {
        if (r.method() === "POST" && /\/(profil|profile)(\?|$)/.test(r.url())) saves += 1
      })
      await save.dblclick()
      await expect(page.locator("[data-profile-saved]")).toBeVisible()
      expect(saves).toBe(1)
      const stored = await payload.findByID({ collection: "customers", id: w2.plain.id, overrideAccess: true })
      expect(stored).toMatchObject({ firstName: "Paulette", phone: "+1 514 555 0100", dietaryNotes: "no nuts" })
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await noSidewaysScroll(page, `profile ${width}`)
      }
    })

    for (const outcome of ["saved", "failed"] as const) {
      test(`profile ${locale}: editing while a save runs (${outcome}): no "saved" for older values, an error still shows`, async ({ page }) => {
        const c = await makeNamedCustomer(payload, { locale })
        await signIn(page, c.id, locale, P.profile[locale])
        await page.route(/\/(profil|profile)(\?|$)/, async (route) => {
          if (route.request().method() !== "POST") return route.fallback()
          await new Promise((r) => setTimeout(r, 1500))
          await route.continue()
        })
        const phone = page.locator("#profile-phone")
        await phone.fill(outcome === "saved" ? "+1 514 555 0111" : "not a phone")
        await page.locator(PROFILE_SAVE).click()
        await expect(page.locator(PROFILE_SAVE)).toBeDisabled()
        // Typed while the save runs.
        await phone.fill("+1 514 555 0122")
        await expect(page.locator(PROFILE_SAVE)).toBeEnabled({ timeout: 15_000 })
        if (outcome === "saved") {
          const stored = await payload.findByID({ collection: "customers", id: c.id, overrideAccess: true })
          expect(stored.phone).toBe("+1 514 555 0111")
          await expect(page.locator("[data-profile-saved]")).toHaveCount(0)
        } else {
          await expect(page.locator("#profile-phone-error")).toBeVisible()
          await expect(page.locator("[data-profile-saved]")).toHaveCount(0)
          await expect(page.locator(".cls-error").first()).toBeVisible()
        }
        await expect(phone).toHaveValue("+1 514 555 0122")
      })
    }

    test(`profile ${locale}: changing the language moves the person to the account in that language`, async ({ page }) => {
      const c = await makeNamedCustomer(payload, { locale })
      await signIn(page, c.id, locale, P.profile[locale])
      const other: Loc = locale === "fr" ? "en" : "fr"
      await page.locator("#profile-language").selectOption(other)
      await page.locator(PROFILE_SAVE).click()
      await page.waitForURL(`**${P.profile[other]}?saved=1`)
      await expect(page.locator("[data-profile-saved]")).toBeVisible()
    })

    test(`profile ${locale}: without JavaScript the form posts and saves, and no field reaches the address`, async ({ browser, baseURL }) => {
      const c = await makeNamedCustomer(payload, { locale })
      const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
      try {
        const page = await context.newPage()
        // Sign in: the verify page needs JavaScript for its button, so set the session through the verify API
        // with scripts on, then carry the cookies into the script-free context.
        const withJs = await browser.newContext({ baseURL })
        const jsPage = await withJs.newPage()
        await signIn(jsPage, c.id, locale, P.profile[locale])
        await context.addCookies(await withJs.cookies())
        await withJs.close()

        await page.goto(P.profile[locale])
        await page.locator("#profile-phone").fill("+1 514 555 0199")
        await page.locator("#profile-dietary").fill("no shellfish")
        await page.locator(PROFILE_SAVE).click()
        await page.waitForLoadState("load")
        const url = new URL(page.url())
        expect(url.search, "no field in the address").toBe("")
        expect(url.pathname).toBe(P.profile[locale])
        await expect(page.locator("#profile-phone")).toHaveCount(1)
        const stored = await payload.findByID({ collection: "customers", id: c.id, overrideAccess: true })
        expect(stored).toMatchObject({ phone: "+1 514 555 0199", dietaryNotes: "no shellfish" })
      } finally {
        await context.close()
      }
    })

    test(`waitlist link ${locale}: opening it removes no one; every state has the sign-in look and its own title`, async ({ page }) => {
      let removals = 0
      await page.route("**/api/waitlist/remove", async (route) => {
        removals += 1
        await route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
      })
      await page.goto(`${P.remove[locale]}?token=abc`)
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
      await expect(page.getByRole("heading", { level: 1 })).toHaveClass(/acc-title/)
      expect(removals).toBe(0)
      await axe(page)
      await page.locator("[data-waitlist-remove-submit]").click()
      await expect(page.locator("[data-waitlist-removed]")).toBeVisible()
      await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
      expect(removals).toBe(1)
      await noSidewaysScroll(page)
    })
  }
})

test.describe("pictures", () => {
useWorld2()
for (const locale of LOCALES) {
  test(`pictures ${locale}`, async ({ page }) => {
    test.setTimeout(300_000)
    const snap = async (name: string) => {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" })
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({ path: `test-results/w6-07b/${locale}-${name}-${width}.png`, fullPage: true })
      }
    }
    const go = async (customerId: number, url: string) => {
      await page.context().clearCookies()
      await signIn(page, customerId, locale, url)
      await page.waitForLoadState("load")
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    }
    await go(w2.statuses.id, P.receipts[locale])
    await expect(page.locator("[data-order-row]")).toHaveCount(4)
    await snap("receipts-paid-and-refunded")
    await go(w2.empty.id, P.receipts[locale])
    await snap("receipts-empty")
    await go(w2.plain.id, P.profile[locale])
    await snap("profile")
    await page.locator("#profile-phone").fill("call me maybe")
    await page.locator("#profile-dietary").fill("x".repeat(501))
    await page.locator(PROFILE_SAVE).click()
    await expect(page.locator("#profile-phone-error")).toBeVisible()
    await snap("profile-errors")
    await page.goto(P.success[locale])
    await snap("after-payment")

    // The waitlist page in each state.
    await page.goto(`${P.remove[locale]}?token=picture`)
    await snap("waitlist-ready")
    await page.route("**/api/waitlist/remove", () => new Promise(() => undefined))
    await page.locator("[data-waitlist-remove-submit]").click()
    await expect(page.locator("[data-waitlist-remove-submit]")).toHaveAttribute("aria-busy", "true")
    await snap("waitlist-sending")
    await page.unroute("**/api/waitlist/remove")
    for (const [name, status] of [["done", 200], ["error", 500], ["expired", 400]] as const) {
      await page.route("**/api/waitlist/remove", (r) => r.fulfill({ status, contentType: "application/json", body: "{}" }))
      await page.goto(`${P.remove[locale]}?token=picture`)
      await page.locator("[data-waitlist-remove-submit]").click()
      await expect(page.locator(name === "done" ? "[data-waitlist-removed]" : name === "expired" ? "[data-waitlist-remove-invalid]" : "[role=alert].cls-banner")).toBeVisible()
      await snap(`waitlist-${name}`)
      await page.unroute("**/api/waitlist/remove")
    }
  })
}
})

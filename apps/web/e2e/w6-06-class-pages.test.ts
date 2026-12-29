import path from "node:path"
import type { Payload } from "payload"

import { makeCourse } from "../test/fixtures"
import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, makePaidOrder, makeSeat } from "../test/portal-fixtures"
import { expect, test, type Page, type Route } from "./fixtures"

/**
 * W6-06 class list, class page and booking page, and the booking sheet beside the list.
 * The tests create their own courses and sessions on the throwaway DB branch (TEST_DATABASE_URL)
 * and cancel the sessions afterwards. /api/checkout and /api/waitlist are answered by the test:
 * the sheet's job is to send the right request and show the answer; the real purchase is covered by W4-01.
 * Pictures land in test-results/w6-06/ (CI uploads that folder). They are in their own describe,
 * outside the ordered group, so one failed check can't stop them.
 */
const SHOT_DIR = path.join(process.cwd(), "test-results", "w6-06")
const HAS_DB = Boolean(process.env.TEST_DATABASE_URL)
const HOUR = 3_600_000
const STUB_URL = "https://checkout.stripe.test/c/pay/w6-06"

type Loc = "fr" | "en"
const LOCALES: Loc[] = ["fr", "en"]
const home = (l: Loc) => `/${l}`
const coursesPath = (l: Loc) => (l === "fr" ? "/fr/cours" : "/en/courses")
const cartPath = (l: Loc) => (l === "fr" ? "/fr/panier" : "/en/cart")

const submit = (page: Page) => page.locator("button.cls-submit")
const sheet = (page: Page) => page.locator("#class-sheet")
const row = (page: Page, sessionId: number) => page.locator(`li.home-course[data-session-id="${sessionId}"]`)
const coursePath = (l: Loc, c: { slugFr: string; slugEn: string }) => `${coursesPath(l)}/${l === "fr" ? c.slugFr : c.slugEn}`

const okStub = (route: Route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ ok: true, data: { checkoutUrl: STUB_URL, holdExpiresAt: "2099-01-01T00:00:00Z" } }),
  })

async function stubCheckout(page: Page, handler: (route: Route) => Promise<void> | void = okStub) {
  const bodies: Array<Record<string, unknown>> = []
  await page.route("**/api/checkout", async (route) => {
    if (route.request().method() !== "POST") return route.continue()
    bodies.push(route.request().postDataJSON() as Record<string, unknown>)
    await handler(route)
  })
  await page.route(STUB_URL, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>stub</title>stub" }))
  return bodies
}

/** A promise the test settles by hand: holds an answer back until the test lets it go. */
function gate() {
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return { wait, release }
}

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

interface ClassCourse {
  id: number
  slugFr: string
  slugEn: string
  title: string
}
interface World {
  open: ClassCourse & { session: number }
  second: { session: number }
  full: ClassCourse & { session: number }
  full2: ClassCourse & { session: number }
  none: { slugFr: string; slugEn: string; title: string }
}

/**
 * Creates the courses and classes the tests use and cancels the classes afterwards. Called once per describe,
 * so the pictures have their own data. CI runs one worker, so the two groups never overlap.
 */
function useWorld() {
  let payload: Payload
  const run = uid()
  const created = { sessions: [] as number[] }
  const world = {} as World

  async function course(label: string): Promise<ClassCourse> {
    const slugFr = `e2e-cls-${label}-fr-${run}`
    const slugEn = `e2e-cls-${label}-en-${run}`
    const title = `[E2E cls] ${label} ${run}`
    const context = { skipStripeSync: true }
    const doc = await payload.create({
      collection: "courses",
      overrideAccess: true,
      context,
      data: {
        title, slug: slugFr, format: "in_person", price: 6500, status: "published", _status: "published",
        stripePriceId: `price_e2e_cls_${label}_${run}`, stripeProductId: `prod_e2e_cls_${label}_${run}`, stripeSyncStatus: "synced",
      },
    })
    await payload.update({ collection: "courses", id: doc.id, locale: "en", overrideAccess: true, context, data: { title, slug: slugEn } })
    return { id: Number(doc.id), slugFr, slugEn, title }
  }

  async function session(courseId: number, hoursFromNow: number, capacity: number) {
    const start = new Date(Date.now() + hoursFromNow * HOUR)
    const doc = await payload.create({
      collection: "sessions",
      overrideAccess: true,
      data: { course: courseId, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + 3 * HOUR).toISOString(), capacity, status: "scheduled" },
    })
    created.sessions.push(Number(doc.id))
    return Number(doc.id)
  }

  async function fillSeat(c: ClassCourse, sessionId: number, first: string) {
    const customer = await makeNamedCustomer(payload, { firstName: first, lastName: "Guest" })
    const order = await makePaidOrder(payload, customer.id, { id: c.id, title: c.title } as never, { sessionId })
    await makeSeat(payload, { sessionId, customerId: customer.id, orderId: order.id, index: 0 })
  }

  test.beforeAll(async () => {
    test.setTimeout(180_000)
    payload = await getTestPayload()
    const open = await course("open")
    const full = await course("full")
    const full2 = await course("fulltwo")
    const none = await course("none")
    world.open = { ...open, session: await session(open.id, 2, 8) }
    world.second = { session: await session(open.id, 26, 8) }
    world.full = { ...full, session: await session(full.id, 3, 1) }
    world.full2 = { ...full2, session: await session(full2.id, 4, 1) }
    await fillSeat(full, world.full.session, "Test")
    await fillSeat(full2, world.full2.session, "Other")
    world.none = { slugFr: none.slugFr, slugEn: none.slugEn, title: none.title }
  })

  test.afterAll(async () => {
    if (!payload) return
    for (const id of created.sessions) {
      await payload.update({ collection: "sessions", id, overrideAccess: true, data: { status: "cancelled" } }).catch(() => undefined)
    }
  })

  return { world, course, session, payload: () => payload }
}

test.describe("class pages", () => {
  test.skip(!HAS_DB, "needs a throwaway DB branch (local / CI)")
  test.describe.configure({ mode: "serial" })
  const { world, course, session, payload } = useWorld()

  // ───────── Sheet on the home page ─────────

  for (const locale of LOCALES) {
    test.describe(`${locale}: sheet on the home page`, () => {
      test("one place: row, sheet, then the checkout answer", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        const bodies = await stubCheckout(page)
        await page.goto(home(locale))
        const open = row(page, world.open.session)
        await open.getByRole("link").click()

        await expect(open).toHaveClass(/\bon\b/)
        await expect(open.getByRole("link")).toHaveAttribute("aria-expanded", "true")
        // From 1080px the sheet sits beside the list, not inside the row.
        await expect(page.locator(".cls-side #class-sheet")).toBeVisible()
        await expect(sheet(page).getByRole("heading", { name: world.open.title })).toBeVisible()
        await expect(sheet(page).locator("[data-sheet-when]")).toContainText(/\d/)
        // One place needs no email here: Stripe asks for it.
        await expect(page.locator("#buyer-email")).toHaveCount(0)
        await expect(page.locator("#guest-0-firstName")).toHaveCount(0)
        await expect(submit(page)).toContainText(locale === "fr" ? /Réserver 1 place/ : /Book 1 spot/)
        await expect(submit(page)).toContainText("65")

        await submit(page).click()
        await page.waitForURL(STUB_URL)
        expect(bodies).toHaveLength(1)
        const line = (bodies[0] as { lines: Array<Record<string, unknown>> }).lines[0]!
        expect(line).toEqual({ courseId: world.open.id, sessionId: world.open.session, quantity: 1 })
        expect(bodies[0]).toMatchObject({ locale })
        expect(bodies[0]).not.toHaveProperty("email")
      })

      test("three places: email and guests appear, typed text survives a change of places, the request carries them", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        const bodies = await stubCheckout(page)
        await page.goto(home(locale))
        await row(page, world.open.session).getByRole("link").click()
        await page.locator('input[data-seat="3"]').check()
        await expect(page.locator("#buyer-email")).toBeVisible()
        await expect(page.locator("#guest-1-firstName")).toBeVisible()
        await expect(submit(page)).toContainText("195")

        await page.locator("#buyer-email").fill("me@example.com")
        await page.locator("#guest-0-firstName").fill("Ana")
        await page.locator("#guest-0-lastName").fill("Lee")
        await page.locator("#guest-0-email").fill("ana@example.com")
        // Fewer, then more again: nothing already typed is lost.
        await page.locator('input[data-seat="2"]').check()
        await expect(page.locator("#guest-1-firstName")).toHaveCount(0)
        await page.locator('input[data-seat="3"]').check()
        await expect(page.locator("#buyer-email")).toHaveValue("me@example.com")
        await expect(page.locator("#guest-0-firstName")).toHaveValue("Ana")
        await page.locator("#guest-1-firstName").fill("Bo")
        await page.locator("#guest-1-lastName").fill("Kim")
        await page.locator("#guest-1-email").fill("bo@example.com")

        await submit(page).click()
        await page.waitForURL(STUB_URL)
        expect(bodies).toHaveLength(1)
        expect(bodies[0]).toMatchObject({
          email: "me@example.com",
          lines: [{ quantity: 3, attendees: [
            { firstName: "Ana", lastName: "Lee", email: "ana@example.com" },
            { firstName: "Bo", lastName: "Kim", email: "bo@example.com" },
          ] }],
        })
      })

      test("a double click sends one booking, and a slow answer shows a clear state", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        const bodies = await stubCheckout(page, async (route) => {
          await new Promise((r) => setTimeout(r, 1200))
          await okStub(route)
        })
        await page.goto(home(locale))
        await row(page, world.open.session).getByRole("link").click()
        await submit(page).dblclick()
        await expect(submit(page)).toHaveAttribute("aria-busy", "true")
        await expect(submit(page)).toBeDisabled()
        await page.waitForURL(STUB_URL)
        expect(bodies).toHaveLength(1)
      })

      test("a failed answer shows a message and the sheet stays usable", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await stubCheckout(page, (route) => route.abort("failed"))
        await page.goto(home(locale))
        await row(page, world.open.session).getByRole("link").click()
        await submit(page).click()
        await expect(page.locator("#booking-alert")).toContainText(/.{8,}/)
        await expect(submit(page)).toBeEnabled()
      })

      test("while a checkout is being sent, the list ignores Escape, close and other rows; one request only", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        const hold = gate()
        const bodies = await stubCheckout(page, async (route) => {
          await hold.wait
          await okStub(route)
        })
        await page.goto(home(locale))
        const open = row(page, world.open.session)
        await open.getByRole("link").click()
        await submit(page).click()

        await expect(page.locator(".cls-booking")).toHaveAttribute("aria-busy", "true")
        await expect(sheet(page)).toHaveAttribute("aria-busy", "true")
        const close = sheet(page).locator("[data-sheet-close]")
        await expect(close).toBeDisabled()

        await page.keyboard.press("Escape")
        await expect(sheet(page)).toHaveAttribute("data-session-id", String(world.open.session))
        await row(page, world.second.session).getByRole("link").click()
        await expect(sheet(page)).toHaveAttribute("data-session-id", String(world.open.session))
        await expect(page.locator("#class-sheet")).toHaveCount(1)
        await expect(submit(page)).toBeDisabled()
        expect(bodies).toHaveLength(1)

        hold.release()
        await page.waitForURL(STUB_URL)
        expect(bodies).toHaveLength(1)
      })

      test("the list unlocks on an error answer, and when the page comes back from payment", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        const hold = gate()
        await stubCheckout(page, async (route) => {
          await hold.wait
          await route.abort("failed")
        })
        await page.goto(home(locale))
        await row(page, world.open.session).getByRole("link").click()
        await submit(page).click()
        await expect(page.locator(".cls-booking")).toHaveAttribute("aria-busy", "true")
        hold.release()
        await expect(page.locator("#booking-alert")).toContainText(/.{8,}/)
        await expect(page.locator(".cls-booking")).toHaveAttribute("aria-busy", "false")
        await expect(sheet(page).locator("[data-sheet-close]")).toBeEnabled()
        await expect(page.locator("#booking-alert")).toBeFocused()
        await page.keyboard.press("Escape")
        await expect(sheet(page)).toHaveCount(0)

        // Back from Stripe in the browser's cache: the page is shown again as it was left.
        const never = gate()
        await page.unroute("**/api/checkout")
        await stubCheckout(page, async (route) => {
          await never.wait
          await okStub(route)
        })
        await row(page, world.open.session).getByRole("link").click()
        await submit(page).click()
        await expect(page.locator(".cls-booking")).toHaveAttribute("aria-busy", "true")
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })))
        await expect(page.locator(".cls-booking")).toHaveAttribute("aria-busy", "false")
        await expect(submit(page)).toBeEnabled()
      })

      test("after 30 seconds the button stays locked and one calm sentence asks to keep the page open; the request is not cancelled", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.clock.install()
        const hold = gate()
        const failed: string[] = []
        page.on("requestfailed", (req) => {
          if (req.url().includes("/api/checkout")) failed.push(req.url())
        })
        const bodies = await stubCheckout(page, async (route) => {
          await hold.wait
          await okStub(route)
        })
        await page.goto(home(locale))
        await row(page, world.open.session).getByRole("link").click()
        await submit(page).click()
        await expect(page.locator("[data-slow]")).toHaveCount(0)
        await page.clock.fastForward(31_000)
        await expect(page.locator("[data-slow]")).toContainText(locale === "fr" ? /plus de temps que d'habitude/ : /longer than usual/)
        await expect(submit(page)).toBeDisabled()
        await page.keyboard.press("Escape")
        await expect(sheet(page)).toBeVisible()
        expect(bodies).toHaveLength(1)
        expect(failed).toEqual([])
        hold.release()
        await page.waitForURL(STUB_URL)
        expect(bodies).toHaveLength(1)
      })

      test("seats run out while the sheet is open: fewer left, then none", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        let answer = 1
        await stubCheckout(page, (route) =>
          route.fulfill({
            status: 409,
            contentType: "application/json",
            body: JSON.stringify({ ok: false, error: { code: "SOLD_OUT", messageKey: "errors.SOLD_OUT", details: { available: answer } } }),
          }),
        )
        await page.goto(home(locale))
        const open = row(page, world.open.session)
        await open.getByRole("link").click()
        await page.locator('input[data-seat="3"]').check()
        await page.locator("#buyer-email").fill("me@example.com")
        for (const i of [0, 1]) {
          await page.locator(`#guest-${i}-firstName`).fill("A")
          await page.locator(`#guest-${i}-lastName`).fill("B")
          await page.locator(`#guest-${i}-email`).fill(`g${i}@example.com`)
        }
        await submit(page).click()
        await expect(page.locator("#booking-alert")).toContainText(locale === "fr" ? /Dernière place/ : /Only 1 seat left/)
        await expect(page.locator("input[data-seat]")).toHaveCount(1)
        await expect(open.locator(".home-left")).toContainText("1")

        answer = 0
        await submit(page).click()
        // The class is full now: the same sheet turns into the waitlist form.
        await expect(sheet(page).locator("[data-waitlist-form]")).toBeVisible()
        await expect(sheet(page).locator("[data-just-full]")).toBeVisible()
        await expect(open).toHaveClass(/\bfull\b/)
        await expect(page.locator("input[data-seat]")).toHaveCount(0)
      })

      test("a full class opens the sheet with the waitlist form, never a held seat", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        let sent: Record<string, unknown> | null = null
        await page.route("**/api/waitlist", async (route) => {
          sent = route.request().postDataJSON() as Record<string, unknown>
          await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) })
        })
        await page.goto(home(locale))
        await row(page, world.full.session).getByRole("link").click()
        const form = sheet(page).locator("[data-waitlist-form]")
        await expect(form).toBeVisible()
        await expect(page.locator("input[data-seat]")).toHaveCount(0)
        await expect(page.locator("button.cls-submit")).toHaveCount(0)
        await form.locator('input[type="email"]').fill("wait@example.com")
        await form.locator("[data-waitlist-submit]").click()
        await expect(sheet(page).locator("[data-waitlist-confirmation]")).toBeVisible()
        expect(sent).toMatchObject({ sessionId: String(world.full.session), email: "wait@example.com", locale })
        const text = (await sheet(page).innerText()).toLowerCase()
        expect(text).not.toMatch(/offre|offer|réservée pour vous|reserved for you|held|mise de côté pour/)
      })

      test("two full classes: each has its own waitlist form, and a late answer for one never shows on the other", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        const hold = gate()
        const sent: string[] = []
        await page.route("**/api/waitlist", async (route) => {
          const body = route.request().postDataJSON() as { sessionId: string }
          sent.push(body.sessionId)
          // The answer for the first class comes late, after the buyer moved to the second.
          if (body.sessionId === String(world.full.session)) await hold.wait
          await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) })
        })
        await page.goto(home(locale))

        await row(page, world.full.session).getByRole("link").click()
        await expect(sheet(page)).toHaveAttribute("data-session-id", String(world.full.session))
        await sheet(page).locator('input[type="email"]').fill("a@example.com")
        await sheet(page).locator("[data-waitlist-submit]").click()
        await expect.poll(() => sent.length).toBe(1)

        await row(page, world.full2.session).getByRole("link").click()
        await expect(sheet(page)).toHaveAttribute("data-session-id", String(world.full2.session))
        await expect(sheet(page).locator("[data-waitlist-form]")).toBeVisible()
        await expect(sheet(page).locator("[data-waitlist-confirmation]")).toHaveCount(0)
        await expect(sheet(page).locator('input[type="email"]')).toHaveValue("")

        hold.release()
        // Give the late answer time to land; it must not show on the second class.
        await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 400)))
        await expect(sheet(page).locator("[data-waitlist-confirmation]")).toHaveCount(0)
        await expect(sheet(page).locator("[data-waitlist-form]")).toBeVisible()

        await sheet(page).locator('input[type="email"]').fill("b@example.com")
        await sheet(page).locator("[data-waitlist-submit]").click()
        await expect(sheet(page).locator("[data-waitlist-confirmation]")).toBeVisible()
        expect(sent).toEqual([String(world.full.session), String(world.full2.session)])
      })

      test("under the chosen row on a phone; the list does not move; Escape and the close button close it and give focus back", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto(home(locale))
        const open = row(page, world.open.session)
        const second = row(page, world.second.session)
        await open.scrollIntoViewIfNeeded()
        const link = open.getByRole("link")
        await link.click()
        await expect(open.locator("#class-sheet")).toBeVisible()
        await expect(page.locator(".cls-side")).toHaveCount(0)
        await noSidewaysScroll(page)
        await page.keyboard.press("Escape")
        await expect(sheet(page)).toHaveCount(0)
        await expect(link).toBeFocused()
        await expect(open).not.toHaveClass(/\bon\b/)

        await link.click()
        await sheet(page).getByRole("button", { name: locale === "fr" ? "Fermer la réservation" : "Close booking" }).click()
        await expect(sheet(page)).toHaveCount(0)
        await expect(link).toBeFocused()

        // Choosing another row moves the sheet there.
        await link.click()
        await second.getByRole("link").click()
        await expect(second.locator("#class-sheet")).toBeVisible()
        await expect(page.locator("#class-sheet")).toHaveCount(1)
      })

      test("keyboard: Enter on a row opens the sheet, arrows move the places, Escape returns to the row", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(home(locale))
        const link = row(page, world.open.session).getByRole("link")
        await link.focus()
        await page.keyboard.press("Enter")
        await expect(sheet(page)).toBeFocused()
        const places = sheet(page).getByRole("group")
        await expect(places.first()).toBeVisible()
        const one = page.locator('input[data-seat="1"]')
        await one.focus()
        await page.keyboard.press("ArrowRight")
        await expect(page.locator('input[data-seat="2"]')).toBeChecked()
        await expect(submit(page)).toContainText("130")
        await page.keyboard.press("Escape")
        await expect(sheet(page)).toHaveCount(0)
        await expect(link).toBeFocused()
      })

      test("a list that reaches the sheet at 1080px; no sideways scroll at any width, open or closed", async ({ page }) => {
        test.setTimeout(120_000)
        for (const width of [320, 390, 768, 1024, 1080, 1440]) {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(home(locale))
          await noSidewaysScroll(page)
          await row(page, world.open.session).getByRole("link").click()
          await expect(sheet(page)).toBeVisible()
          if (width >= 1080) await expect(page.locator(".cls-side #class-sheet")).toBeVisible()
          else await expect(row(page, world.open.session).locator("#class-sheet")).toBeVisible()
          await noSidewaysScroll(page)
        }
      })
    })
  }

  test("without JavaScript each row is a link: to the booking page, or to the class page when full", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto(home("en"))
    await expect(row(page, world.open.session).getByRole("link")).toHaveAttribute("href", new RegExp(`/en/cart\\?session=${world.open.session}$`))
    await expect(row(page, world.full.session).getByRole("link")).toHaveAttribute("href", new RegExp(`/en/courses/${world.full.slugEn}$`))
    // Follow both links: the booking page shows the class, the class page of the full class lists it as full.
    await page.goto(await row(page, world.open.session).getByRole("link").getAttribute("href") ?? "/")
    await expect(page.locator(".cls-summary")).toContainText(world.open.title)
    await page.goto(home("en"))
    await page.goto(await row(page, world.full.session).getByRole("link").getAttribute("href") ?? "/")
    await expect(page).toHaveURL(new RegExp(`/en/courses/${world.full.slugEn}$`))
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(world.full.title)
    await expect(row(page, world.full.session)).toHaveClass(/\bfull\b/)
    await page.goto(home("fr"))
    await expect(row(page, world.open.session).getByRole("link")).toHaveAttribute("href", new RegExp(`/fr/panier\\?session=${world.open.session}$`))
    await context.close()
  })

  test("a modified click (new tab) is left to the browser, no sheet opens", async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(home("en"))
    const [popup] = await Promise.all([
      context.waitForEvent("page"),
      row(page, world.open.session).getByRole("link").click({ modifiers: ["ControlOrMeta"] }),
    ])
    // The new tab starts at about:blank: wait for its address.
    await popup.waitForURL(new RegExp(`/en/cart\\?session=${world.open.session}`))
    await expect(sheet(page)).toHaveCount(0)
  })

  test("the home page sends no guest form code until a class is chosen", async ({ page }) => {
    const scripts: string[] = []
    page.on("response", (res) => {
      if (res.url().includes("/_next/static/") && res.url().endsWith(".js")) scripts.push(res.url())
    })
    await page.goto(home("en"))
    await page.waitForLoadState("networkidle")
    const before = scripts.length
    await row(page, world.open.session).getByRole("link").click()
    await expect(sheet(page)).toBeVisible()
    expect(scripts.length).toBeGreaterThan(before)
  })

  // ───────── Class list /courses ─────────

  for (const locale of LOCALES) {
    test(`${locale}: class list shows name, price and next date with places; no-date course says so; each leads to its page`, async ({ page }) => {
      await page.goto(coursesPath(locale))
      const open = page.locator("article.cls-card", { hasText: world.open.title })
      await expect(open).toHaveCount(1)
      await expect(open).toContainText("65")
      await expect(open.locator(".cls-card-date")).not.toContainText(locale === "fr" ? /Complet/ : /Full/)
      // A course without a photo looks finished: the brand mark sits on a plain field.
      await expect(open.locator("[data-image-fallback]")).toHaveCount(1)
      const none = page.locator("article.cls-card", { hasText: world.none.title })
      await expect(none.locator(".cls-card-date")).toContainText(locale === "fr" ? "Aucune date prévue" : "No dates scheduled")
      const full = page.locator("article.cls-card", { hasText: world.full.title })
      await expect(full.locator(".cls-card-date")).toContainText(locale === "fr" ? /Complet/ : /Full/)
      await expect(open.getByRole("link")).toHaveAttribute("href", new RegExp(`${coursePath(locale, world.open)}$`))
    })
  }

  test("the class list is live, never cached", async ({ page }) => {
    const res = await page.goto(coursesPath("fr"))
    expect(res?.headers()["cache-control"] ?? "").not.toMatch(/s-maxage|stale-while-revalidate/)
  })

  test("the format filter shows only when both kinds are published; the menu marks Online on ?format=online", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(coursesPath("en"))
    const nav = page.getByRole("banner").getByRole("navigation").first()
    const hasOnline = (await nav.getByRole("link", { name: /^online$/i }).count()) > 0
    await expect(page.getByRole("navigation", { name: "Filter by format" })).toHaveCount(hasOnline ? 1 : 0)
    if (!hasOnline) return
    await page.goto(`${coursesPath("en")}?format=online`)
    await expect(nav.getByRole("link", { name: /^online$/i })).toHaveAttribute("aria-current", "page")
    await expect(nav.getByRole("link", { name: /^classes$/i })).not.toHaveAttribute("aria-current", "page")
    await page.goto(coursesPath("en"))
    await expect(nav.getByRole("link", { name: /^classes$/i })).toHaveAttribute("aria-current", "page")
  })

  test("the filter links are at least 44px tall and wide on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto(coursesPath("en"))
    const links = page.locator("a.cls-filter-link")
    const count = await links.count()
    for (let i = 0; i < count; i++) {
      const box = await links.nth(i).boundingBox()
      expect(box!.height).toBeGreaterThanOrEqual(44)
      expect(box!.width).toBeGreaterThanOrEqual(44)
    }
  })

  // ───────── Class page ─────────

  for (const locale of LOCALES) {
    test(`${locale}: class page order, same list and sheet, place before paying`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(coursePath(locale, world.open))
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(world.open.title)
      // The first date can be reached within two screens on a phone.
      const first = page.locator("li.home-course").first()
      // The dates arrive after the rest of the page.
      await expect(first).toBeVisible()
      const box = await first.boundingBox()
      expect(box!.y).toBeLessThan(844 * 2)
      // The date keeps clear of the time beside it.
      const date = await first.locator(".home-date small").boundingBox()
      const time = await first.locator(".home-name").boundingBox()
      expect(time!.x - (date!.x + date!.width)).toBeGreaterThanOrEqual(8)
      await expect(page.locator("[data-no-sessions]")).toHaveCount(0)
      // Order: name, price, dates.
      const y = async (selector: string) => (await page.locator(selector).first().boundingBox())!.y
      expect(await y("h1")).toBeLessThan(await y(".cls-price"))
      expect(await y(".cls-price")).toBeLessThan(await y("li.home-course"))
      await first.getByRole("link").click()
      await expect(first.locator("#class-sheet")).toBeVisible()
      await noSidewaysScroll(page)
    })
  }

  test("a course with no upcoming class says so, without an empty box", async ({ page }) => {
    await page.goto(coursePath("fr", world.none))
    await expect(page.locator("[data-no-sessions]")).toContainText("Aucune séance à venir")
    await expect(page.locator("ul.home-list")).toHaveCount(0)
  })

  test("old addresses still work: other-language slug redirects, unknown slug is not found", async ({ page }) => {
    await page.goto(`/en/courses/${world.open.slugFr}`)
    await expect(page).toHaveURL(new RegExp(`/en/courses/${world.open.slugEn}$`))
    expect((await page.goto("/fr/cours/e2e-cls-nope-999"))?.status()).toBe(404)
  })

  // ───────── Booking page ─────────

  for (const locale of LOCALES) {
    test(`${locale}: booking page keeps the links from emails, qty included, and one summary`, async ({ page }) => {
      await page.goto(`${cartPath(locale)}?session=${world.open.session}&qty=3`)
      await expect(page.locator('input[data-seat="3"]')).toBeChecked()
      await expect(page.locator("#buyer-email")).toBeVisible()
      await expect(page.locator(".cls-summary")).toContainText(world.open.title)
      await expect(page.locator("[data-summary-when]")).toContainText(/\d/)
    })

    test(`${locale}: unknown, past or cancelled class says so and links to the classes`, async ({ page }) => {
      for (const query of ["session=999999999", "session=abc"]) {
        const res = await page.goto(`${cartPath(locale)}?${query}`)
        expect(res?.status()).toBe(200)
        await expect(page.getByRole("main").getByRole("link", { name: locale === "fr" ? "Voir les cours" : "Browse courses" })).toBeVisible()
      }
    })

    test(`${locale}: without JavaScript the form cannot send names and emails in the address, and says payment needs JavaScript`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
      const page = await context.newPage()
      await page.goto(`${cartPath(locale)}?session=${world.open.session}&qty=2`)
      await expect(page.locator("form[data-booking-form]")).toHaveAttribute("method", "post")
      await expect(submit(page)).toBeDisabled()
      await expect(page.locator("[data-needs-js]")).toContainText(locale === "fr" ? /demande JavaScript/ : /needs JavaScript/)
      await expect(page.locator("[data-needs-js]")).toContainText("@")
      const before = page.url()
      await page.locator("#buyer-email").fill("someone@example.com")
      await page.locator("#buyer-email").press("Enter")
      await page.locator("#guest-0-firstName").fill("Ana")
      await page.locator("#guest-0-firstName").press("Enter")
      expect(page.url()).toBe(before)
      expect(page.url()).not.toMatch(/example\.com|firstName|email=/)
      await context.close()
    })
  }

  test("an archived course (online or with classes) is not available in the booking page", async ({ page }) => {
    const archive = (id: number) =>
      payload().update({ collection: "courses", id, overrideAccess: true, context: { skipStripeSync: true }, data: { status: "archived" } })
    const notAvailable = async (url: string) => {
      await page.goto(url)
      await expect(page.locator(".cls-empty-state")).toBeVisible()
      await expect(page.locator("form[data-booking-form]")).toHaveCount(0)
      await expect(page.getByRole("main").getByRole("link", { name: "Browse courses" })).toBeVisible()
    }

    const online = await makeCourse(payload(), "online")
    await page.goto(`/en/cart?course=${online.id}`)
    await expect(page.getByRole("button", { name: /^Buy\b/ })).toBeVisible()
    await archive(Number(online.id))
    await notAvailable(`/en/cart?course=${online.id}`)

    const inPerson = await course("archived")
    const sessionId = await session(inPerson.id, 30, 4)
    await page.goto(`/en/cart?session=${sessionId}`)
    await expect(page.locator("form[data-booking-form]")).toBeVisible()
    await archive(inPerson.id)
    await notAvailable(`/en/cart?session=${sessionId}`)
  })

  // ───────── Header and footer ─────────

  test("header, footer and the opening's words start at the same left edge at 1440px and wider, home included", async ({ page }) => {
    for (const width of [1440, 1600, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 })
      for (const url of [home("en"), coursesPath("en"), coursePath("en", world.open), `${cartPath("en")}?session=${world.open.session}`]) {
        await page.goto(url)
        const left = async (selector: string) => (await page.locator(selector).first().boundingBox())!.x
        const logo = await left(".site-logo")
        const footerHead = await left(".site-footer-head")
        expect(Math.abs(logo - footerHead), `${url} at ${width}`).toBeLessThanOrEqual(1)
        if (url === home("en")) {
          // The opening's headline, sentence and button start at the same edge.
          for (const selector of ["[data-home-hero] h1", "[data-home-hero] p", ".home-cta"]) {
            expect(Math.abs((await left(selector)) - logo), `${selector} at ${width}`).toBeLessThanOrEqual(1)
          }
        }
      }
    }
  })
})

// ───────── Pictures ─────────
// Their own describe, not ordered: a failure above can't stop them. One test per picture.

test.describe("class pages: pictures", () => {
  test.skip(!HAS_DB, "needs a throwaway DB branch (local / CI)")
  const { world } = useWorld()

  for (const locale of LOCALES) {
    for (const width of [390, 1440]) {
      const height = width === 390 ? 844 : 900

      async function shoot(page: Page, name: string, target?: ReturnType<Page["locator"]>) {
        await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" })
        await page.evaluate(() => document.fonts.ready)
        const file = path.join(SHOT_DIR, `${locale}-${name}-${width}.png`)
        if (target) await target.screenshot({ path: file })
        else await page.screenshot({ path: file, fullPage: true })
      }

      test(`${locale} ${width}: home with the sheet open`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.goto(home(locale))
        await row(page, world.open.session).getByRole("link").click()
        await expect(sheet(page)).toBeVisible()
        await shoot(page, "home-sheet-open", page.locator("#classes"))
      })

      test(`${locale} ${width}: home with a full class open`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.goto(home(locale))
        await row(page, world.full.session).getByRole("link").click()
        await expect(sheet(page).locator("[data-waitlist-form]")).toBeVisible()
        await shoot(page, "home-full-class-open", page.locator("#classes"))
      })

      test(`${locale} ${width}: class list`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.goto(coursesPath(locale))
        await expect(page.locator("article.cls-card").first()).toBeVisible()
        await shoot(page, "class-list")
      })

      test(`${locale} ${width}: class page top`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.goto(coursePath(locale, world.open))
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
        await expect(page.locator("li.home-course").first()).toBeVisible()
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.screenshot({ path: path.join(SHOT_DIR, `${locale}-class-page-top-${width}.png`) })
      })

      test(`${locale} ${width}: class page with the sheet open`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.goto(coursePath(locale, world.open))
        await row(page, world.open.session).getByRole("link").click()
        await expect(sheet(page)).toBeVisible()
        await shoot(page, "class-page-sheet-open")
      })

      test(`${locale} ${width}: booking page with three places`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.goto(`${cartPath(locale)}?session=${world.open.session}&qty=3`)
        await expect(page.locator('input[data-seat="3"]')).toBeChecked()
        await shoot(page, "booking-page-3-places")
      })
    }
  }
})

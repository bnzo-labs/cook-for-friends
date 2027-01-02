import type { Page } from "@playwright/test"

import { getTestPayload, uid } from "../test/integration"
import { makePaidOrder, makeSeat } from "../test/portal-fixtures"
import { expect, test } from "./fixtures"

/**
 * W6-02: the admin opens on a calendar of classes.
 * Needs a throwaway database and a seeded staff user (E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD).
 * Screenshots go to test-results/w6-02 (CI artifact) at 390 and 1440 px, in Spanish and English.
 * They live in their own tests, outside the serial group, so one failed check cannot lose the pictures.
 * The 390px pictures are of the visible screen, because fixed bars land wrong in full-page pictures.
 */
const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD, TEST_DATABASE_URL } = process.env
test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD || !TEST_DATABASE_URL, "needs a throwaway database and seeded staff creds")

type Lang = "es" | "en"
const WORDS = {
  es: { needs: "Por atender", add: "Añadir clase", nothing: "Nada por ahora.", more: "Más", thisWeek: "Esta semana", next: "Semana siguiente", cancelled: "Cancelada", close: "Cerrar", missing: "No encontramos esta clase", revenue: "Ingresos", rowWeek: "Esta semana", rowMonth: "Este mes", change: "Frente al periodo anterior" },
  en: { needs: "Needs you", add: "Add class", nothing: "Nothing right now.", more: "More", thisWeek: "This week", next: "Next week", cancelled: "Cancelled", close: "Close", missing: "We can't find this class", revenue: "Revenue", rowWeek: "This week", rowMonth: "This month", change: "Against the previous period" },
} as const

async function login(page: Page, lang: Lang, baseURL: string) {
  await page.goto("/admin/login")
  await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
  await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/, { timeout: 30_000 })
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
}

const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

const DAY = 86_400_000

async function firstCourse() {
  const payload = await getTestPayload()
  const [course] = (await payload.find({ collection: "courses", where: { format: { equals: "in_person" } }, limit: 1, depth: 0 })).docs
  if (!course) throw new Error("W6-02 test needs a seeded in-person course")
  return { payload, course }
}

async function makeClass(offsetDays: number, status: "scheduled" | "cancelled" = "scheduled") {
  const { payload, course } = await firstCourse()
  const startsAt = new Date(Date.now() + offsetDays * DAY)
  return payload.create({
    collection: "sessions",
    data: { course: course.id, startsAt: startsAt.toISOString(), endsAt: new Date(+startsAt + 3 * 3_600_000).toISOString(), capacity: 8, status },
  })
}

/** A class with two people coming (phone and dietary note on both) and one person waiting. Fictional data. */
async function makeFullClass() {
  const { payload, course } = await firstCourse()
  const session = await makeClass(2)
  const customers: number[] = []
  const orders: number[] = []
  const seats: number[] = []
  const people = [
    { firstName: "Camille", lastName: "Fontaine", phone: "514-555-0142", dietaryNotes: "Vegetarian" },
    { firstName: "Daniel", lastName: "Okafor", phone: "438-555-0187", dietaryNotes: "No peanuts" },
  ]
  for (const p of people) {
    const customer = await payload.create({
      collection: "customers",
      data: { email: `w6-${uid()}@example.com`, preferredLocale: "en", ...p },
      overrideAccess: true,
    })
    customers.push(customer.id)
    const order = await makePaidOrder(payload, customer.id, course as never, { sessionId: session.id })
    orders.push(order.id)
    const seat = await makeSeat(payload, { sessionId: session.id, customerId: customer.id, orderId: order.id, index: 0, attendeeName: `${p.firstName} ${p.lastName}` })
    seats.push(seat.id)
  }
  const waiting = await payload.create({
    collection: "waitlist-entries",
    data: { session: session.id, email: `w6-wait-${uid()}@example.com`, locale: "en", status: "waiting" },
    overrideAccess: true,
  })
  return {
    id: session.id,
    async remove() {
      const del = (collection: "enrollments" | "orders" | "customers" | "waitlist-entries" | "sessions", id: number) =>
        payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
      for (const id of seats) await del("enrollments", id)
      await del("waitlist-entries", waiting.id)
      for (const id of orders) await del("orders", id)
      for (const id of customers) await del("customers", id)
      await del("sessions", session.id)
    },
  }
}

test.describe.serial("W6-02 admin calendar", () => {
  let classId: number
  let cancelledId: number

  test.beforeAll(async () => {
    classId = (await makeClass(2)).id
    cancelledId = (await makeClass(3, "cancelled")).id
  })

  test.afterAll(async () => {
    const payload = await getTestPayload()
    for (const id of [classId, cancelledId]) if (id) await payload.delete({ collection: "sessions", id }).catch(() => undefined)
  })

  for (const lang of ["es", "en"] as const) {
    test(`${lang}: weeks, class panel, Back and focus`, async ({ page, baseURL }) => {
      const w = WORDS[lang]
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin")
      await expect(page.getByRole("heading", { name: w.needs })).toBeVisible()
      await expect(page.getByRole("link", { name: w.add })).toBeVisible()
      await expect(page.locator(".cff-day.is-today")).toHaveCount(1)

      // Changing weeks changes `week` in the URL; "This week" brings it back.
      await page.getByRole("link", { name: w.next }).click()
      await expect(page).toHaveURL(/[?&]week=\d{4}-\d{2}-\d{2}/)
      await page.getByRole("link", { name: w.thisWeek }).click()
      await expect(page).not.toHaveURL(/week=/)

      // A week that is not a date falls back to the current week.
      await page.goto("/admin?week=nonsense")
      await expect(page.locator(".cff-day.is-today")).toHaveCount(1)

      // A cancelled class is crossed out and says so.
      const cancelled = page.locator(`[data-class-id="${cancelledId}"]`)
      await expect(cancelled).toContainText(w.cancelled)

      // Open a class: the URL holds it, the calendar does not move or change size.
      const tile = page.locator(`[data-class-id="${classId}"]`)
      await expect(tile).toBeVisible()
      const calendar = page.locator(".cff-cal")
      const before = await calendar.boundingBox()
      await tile.click()
      await expect(page).toHaveURL(new RegExp(`class=${classId}`))
      const panel = page.locator(".cff-panel")
      await expect(panel).toBeVisible()
      await expect(panel.getByRole("link", { name: /^(Open class|Abrir la clase)$/ })).toHaveAttribute("href", `/admin/collections/sessions/${classId}`)
      // The course name is the title only, and seats are written once.
      await expect(panel.locator(".cff-facts dt")).toHaveCount(3)
      await expect(panel.locator(".cff-facts")).not.toContainText(/\d+\/\d+/)
      const after = await calendar.boundingBox()
      expect(after?.x).toBe(before?.x)
      expect(after?.width).toBe(before?.width)

      // Close returns to "Needs you" and focus returns to the class.
      await panel.getByRole("link", { name: w.close }).click()
      await expect(page).not.toHaveURL(/class=/)
      await expect(page.getByRole("heading", { name: w.needs })).toBeVisible()
      await expect(tile).toBeFocused()

      // Back goes to the class again, Back once more to "Needs you".
      await page.goBack()
      await expect(page.locator(".cff-panel")).toBeVisible()
      await page.goBack()
      await expect(page.getByRole("heading", { name: w.needs })).toBeVisible()
    })

    test(`${lang}: unknown class, empty "Needs you", phone bar`, async ({ page, baseURL }) => {
      const w = WORDS[lang]
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })

      await page.goto("/admin?class=987654321")
      await expect(page.getByRole("heading", { name: w.missing })).toBeVisible()

      // "Needs you" shows only what applies. When nothing does, it says so.
      await page.goto("/admin")
      const lines = await page.locator(".cff-needs li").count()
      if (lines === 0) await expect(page.getByText(w.nothing)).toBeVisible()
      else test.info().annotations.push({ type: "note", description: `Needs you had ${lines} line(s); the empty message was not shown on this database.` })

      // Phone: bottom bar with five places, and the panel covers the screen with a way back.
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto("/admin")
      const tabs = page.locator("nav.cff-tabs")
      await expect(tabs.getByRole("link")).toHaveCount(5)
      await expect(page.locator("nav.cff-nav")).toBeHidden()
      await page.locator(`[data-class-id="${classId}"]`).click()
      const back = page.locator(".cff-panel__back")
      await expect(back).toBeVisible()
      await back.click()
      await expect(page).not.toHaveURL(/class=/)

      // Tablet: the panel slides over the top bar, so its Close must stay on top.
      await page.setViewportSize({ width: 1024, height: 768 })
      await page.locator(`[data-class-id="${classId}"]`).click()
      await page.locator(".cff-panel__close").click()
      await expect(page).not.toHaveURL(/class=/)

      await page.setViewportSize({ width: 390, height: 844 })
      await tabs.getByRole("link", { name: w.more }).click()
      await expect(page).toHaveURL(/\/admin\/more/)
      await expect(page.getByRole("link", { name: w.revenue })).toBeVisible()
    })

    test(`${lang}: menu order, current page and revenue table`, async ({ page, baseURL }) => {
      const w = WORDS[lang]
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin")
      const groups = await page.locator("nav.cff-nav > section").evaluateAll((els) => els.map((el) => el.querySelector("h2")?.textContent ?? "home"))
      expect(groups).toHaveLength(4)
      await expect(page.locator("nav.cff-nav a[aria-current='page']")).toHaveCount(1)
      await expect(page.locator("nav.cff-nav details.cff-nav__more")).not.toHaveAttribute("open", "")

      // Revenue: money like "$1,230.00" in both languages, plain numbers, named rows and column.
      await page.goto("/admin/revenue")
      const week = page.getByTestId("revenue-week")
      await expect(week).toContainText(w.rowWeek)
      await expect(page.getByTestId("revenue-month")).toContainText(w.rowMonth)
      await expect(page.getByRole("columnheader", { name: w.change })).toBeVisible()
      await expect(week).not.toContainText("CAD")
      await expect(week.locator("td").nth(0)).toHaveText(/^\$[\d,]+\.\d{2}$/)
      await expect(week.locator("td").nth(1)).toHaveText(/^\d+$/)
    })
  }

  test("More opens by itself when the current page is inside it", async ({ page, baseURL }) => {
    await login(page, "en", baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/admin")
    const more = page.locator("nav.cff-nav details.cff-nav__more")
    await expect(more).not.toHaveAttribute("open", "")
    const href = await more.locator("a").first().getAttribute("href")
    expect(href, "a link inside More").toBeTruthy()
    await page.goto(href!)
    await expect(more).toHaveAttribute("open", "")
  })

  test("Revenue, More and every other admin screen have the menu, the bottom bar and one logo", async ({ page, baseURL }) => {
    await login(page, "en", baseURL!)
    const screens = ["/admin", "/admin/revenue", "/admin/more", "/admin/collections/sessions", `/admin/collections/sessions/${classId}`]
    // The one logo: the menu's on a laptop, the top bar's on a phone. Payload's own is never shown.
    // The arrow of the content language switch is an svg in that bar too, but not a logo.
    const visibleLogos = () =>
      page.evaluate(() => {
        const shown = (el: Element) => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"
        }
        return [...document.querySelectorAll("img[alt='Cook For Friends'], .step-nav__home, .app-header svg:not(.localizer svg)")].filter(shown).length
      })
    for (const path of screens) {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(path)
      await expect(page.locator("nav.cff-nav"), `${path}: menu on a laptop`).toBeVisible()
      // "Add class" is the main button of Home and Classes only, not of every screen.
      const main = path === "/admin" || path === "/admin/collections/sessions"
      await expect(page.locator(".cff-add"), `${path}: Add class`).toHaveCount(main ? 1 : 0)
      await expect(page.locator("nav.cff-tabs"), `${path}: no bottom bar on a laptop`).toBeHidden()
      expect(await visibleLogos(), `${path}: logos on a laptop`).toBe(1)

      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(path)
      await expect(page.locator("nav.cff-tabs"), `${path}: bottom bar on a phone`).toBeVisible()
      await expect(page.locator(".app-header__mobile-nav-toggler"), `${path}: Payload's menu button`).toBeHidden()
      expect(await visibleLogos(), `${path}: logos on a phone`).toBe(1)
    }
    // Home, Revenue and More show no Payload bar at all.
    for (const path of ["/admin", "/admin/revenue", "/admin/more"]) {
      await page.goto(path)
      await expect(page.locator(".app-header"), `${path}: Payload's bar`).toBeHidden()
    }
    // Lists and forms keep the content language switch, with no avatar.
    await page.goto("/admin/collections/sessions")
    await expect(page.locator(".app-header__account")).toBeHidden()
  })

  test("no sideways scroll on Home, a list and an edit form", async ({ page, baseURL }) => {
    await login(page, "es", baseURL!)
    for (const path of ["/admin", "/admin/collections/sessions", `/admin/collections/sessions/${classId}`, "/admin/revenue"]) {
      for (const width of [320, 390, 768, 1024, 1180, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(path)
        await page.evaluate(() => document.fonts.ready.then(() => undefined))
        await expect.poll(() => noSidewaysScroll(page), { message: `${path} at ${width}px` }).toBeLessThanOrEqual(0)
      }
    }
  })

  test("a signed-out visitor is sent to the login page", async ({ page }) => {
    await page.context().clearCookies()
    await page.goto("/admin")
    await page.waitForURL(/\/admin\/login/, { timeout: 15_000 })
    await expect(page.locator(".cff-cal")).toHaveCount(0)
  })
})

/* ── Pictures: one test per language and width, outside the serial group ─────────────────── */
test.describe("W6-02 pictures", () => {
  let full: Awaited<ReturnType<typeof makeFullClass>>
  let editId: number

  test.beforeAll(async () => {
    full = await makeFullClass()
    editId = full.id
  })
  test.afterAll(async () => {
    await full?.remove()
  })

  for (const lang of ["es", "en"] as const) {
    for (const width of [390, 1440] as const) {
      test(`pictures ${lang} ${width}`, async ({ page, baseURL }) => {
        const dir = "test-results/w6-02"
        // The phone pictures show the screen as seen; the laptop ones show the whole page.
        const shot = (name: string) => page.screenshot({ path: `${dir}/${name}-${lang}-${width}.png`, fullPage: width !== 390 })
        await login(page, lang, baseURL!)
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        const settle = () => page.evaluate(() => document.fonts.ready.then(() => undefined))

        await page.goto("/admin")
        await settle()
        await shot("home")

        await page.goto(`/admin?class=${full.id}`)
        await expect(page.locator(".cff-panel .cff-rows li")).toHaveCount(3)
        await settle()
        await shot("home-class-open")

        for (const [name, path] of [
          ["revenue", "/admin/revenue"],
          ["classes-list", "/admin/collections/sessions"],
          ["class-edit", `/admin/collections/sessions/${editId}`],
        ] as const) {
          await page.goto(path)
          await expect(page.locator(".cff-top")).toBeVisible() // the menu is hidden on a phone on purpose
          await settle()
          await shot(name)
        }

        // The login page, signed out.
        const context = await page.context().browser()!.newContext({ baseURL: baseURL!, locale: lang === "es" ? "es-ES" : "en-CA" })
        const anon = await context.newPage()
        await anon.setViewportSize({ width, height: 900 })
        await anon.goto("/admin/login")
        await expect(anon.locator("input#field-email")).toBeVisible()
        await anon.screenshot({ path: `${dir}/login-${lang}-${width}.png`, fullPage: width !== 390 })
        await context.close()
      })
    }
  }
})

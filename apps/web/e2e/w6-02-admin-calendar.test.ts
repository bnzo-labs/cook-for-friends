import type { Page } from "@playwright/test"

import { getTestPayload } from "../test/integration"
import { expect, test } from "./fixtures"

/**
 * W6-02: the admin opens on a calendar of classes.
 * Needs a throwaway database and a seeded staff user (E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD).
 * Screenshots are attached to the report at 390 and 1440 px, in Spanish and English.
 */
const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD, TEST_DATABASE_URL } = process.env
test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD || !TEST_DATABASE_URL, "needs a throwaway database and seeded staff creds")

type Lang = "es" | "en"
const WORDS = {
  es: { needs: "Te necesita", add: "Añadir clase", nothing: "Nada por ahora.", more: "Más", thisWeek: "Esta semana", next: "Semana siguiente", cancelled: "Cancelada", close: "Cerrar", missing: "No encontramos esta clase" },
  en: { needs: "Needs you", add: "Add class", nothing: "Nothing right now.", more: "More", thisWeek: "This week", next: "Next week", cancelled: "Cancelled", close: "Close", missing: "We can't find this class" },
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

test.describe.serial("W6-02 admin calendar", () => {
  let classId: number
  let cancelledId: number

  test.beforeAll(async () => {
    const payload = await getTestPayload()
    const [course] = (await payload.find({ collection: "courses", limit: 1, depth: 0 })).docs
    if (!course) throw new Error("W6-02 test needs a seeded course")
    const day = 86_400_000
    const make = async (offsetDays: number, status: "scheduled" | "cancelled") => {
      const startsAt = new Date(Date.now() + offsetDays * day)
      return payload.create({
        collection: "sessions",
        data: { course: course.id, startsAt: startsAt.toISOString(), endsAt: new Date(+startsAt + 3 * 3_600_000).toISOString(), capacity: 8, status },
      })
    }
    classId = (await make(2, "scheduled")).id
    cancelledId = (await make(3, "cancelled")).id
  })

  test.afterAll(async () => {
    const payload = await getTestPayload()
    for (const id of [classId, cancelledId]) if (id) await payload.delete({ collection: "sessions", id }).catch(() => undefined)
  })

  for (const lang of ["es", "en"] as const) {
    test(`${lang}: weeks, class panel, Back and focus`, async ({ page, baseURL }, info) => {
      const w = WORDS[lang]
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin")
      await expect(page.getByRole("heading", { name: w.needs })).toBeVisible()
      await expect(page.getByRole("link", { name: w.add })).toBeVisible()
      await expect(page.locator(".cff-day.is-today")).toHaveCount(1)
      await info.attach(`home-${lang}-1440.png`, { contentType: "image/png", body: await page.screenshot({ fullPage: true }) })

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
      const after = await calendar.boundingBox()
      expect(after?.x).toBe(before?.x)
      expect(after?.width).toBe(before?.width)
      await info.attach(`home-class-open-${lang}-1440.png`, { contentType: "image/png", body: await page.screenshot({ fullPage: true }) })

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

    test(`${lang}: unknown class, empty "Needs you", phone bar`, async ({ page, baseURL }, info) => {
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
      await info.attach(`home-${lang}-390.png`, { contentType: "image/png", body: await page.screenshot({ fullPage: true }) })
      await page.locator(`[data-class-id="${classId}"]`).click()
      const back = page.locator(".cff-panel__back")
      await expect(back).toBeVisible()
      await info.attach(`home-class-open-${lang}-390.png`, { contentType: "image/png", body: await page.screenshot({ fullPage: true }) })
      await back.click()
      await expect(page).not.toHaveURL(/class=/)
      await tabs.getByRole("link", { name: w.more }).click()
      await expect(page).toHaveURL(/\/admin\/more/)
      await expect(page.getByRole("link", { name: /Revenue|Ingresos/ })).toBeVisible()
    })

    test(`${lang}: menu order, current page, revenue, list, form and login screenshots`, async ({ page, baseURL, browser }, info) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin")
      const groups = await page.locator("nav.cff-nav > section").evaluateAll((els) => els.map((el) => el.querySelector("h2")?.textContent ?? "home"))
      expect(groups).toHaveLength(4)
      await expect(page.locator("nav.cff-nav a[aria-current='page']")).toHaveCount(1)
      await expect(page.locator("nav.cff-nav details.cff-nav__more")).not.toHaveAttribute("open", "")

      for (const [name, path] of [
        ["revenue", "/admin/revenue"],
        ["classes-list", "/admin/collections/sessions"],
        ["class-edit", `/admin/collections/sessions/${classId}`],
      ] as const) {
        for (const width of [390, 1440]) {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(path)
          await page.evaluate(() => document.fonts.ready.then(() => undefined))
          await expect(page.locator("a[href='/admin/collections/sessions/create']").first()).toBeVisible()
          await info.attach(`${name}-${lang}-${width}.png`, { contentType: "image/png", body: await page.screenshot({ fullPage: true }) })
        }
      }

      // The login page, signed out.
      const context = await browser.newContext({ baseURL: baseURL!, locale: lang === "es" ? "es-ES" : "en-CA" })
      const anon = await context.newPage()
      for (const width of [390, 1440]) {
        await anon.setViewportSize({ width, height: 900 })
        await anon.goto("/admin/login")
        await expect(anon.locator("input#field-email")).toBeVisible()
        await info.attach(`login-${lang}-${width}.png`, { contentType: "image/png", body: await anon.screenshot({ fullPage: true }) })
      }
      await context.close()
    })
  }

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

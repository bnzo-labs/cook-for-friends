import type { Browser, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/**
 * W4-20: admin polish + EN/ES admin UI screenshots.
 *
 * Captures screenshots at 1440×900 and 390×844 for:
 *   - Login page
 *   - Dashboard (ES default + EN switch)
 *   - Nav open at 390 (hamburger click)
 *   - Nav expanded at 1440 (sidebar always visible)
 *   - Courses list
 *   - Course edit (first record)
 *   - Sessions list
 *   - Session edit (first record)
 *
 * ES shots use a browser context with locale: 'es-ES' so the Accept-Language
 * header is set correctly and Payload renders Spanish strings even in CI.
 *
 * Outputs land in e2e/__screenshots__/w4-20-*.png and are uploaded as a CI
 * artifact (name: w4-20-screenshots) for visual inspection.
 *
 * Skipped when E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD are absent.
 */

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD } = process.env

const DESKTOP = { width: 1440, height: 900 }
const MOBILE = { width: 390, height: 844 }

async function login(page: Page) {
  await page.goto("/admin/login")
  await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
  await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin(\/)?$/, { timeout: 20_000 })
}

/**
 * Login using a manually created context (e.g. with locale override).
 * Note: manual contexts are not covered by the CSP guard fixture — that's
 * acceptable for screenshot-only tests.
 */
async function loginInContext(browser: Browser, viewport: { width: number; height: number }, locale: string) {
  const context = await browser.newContext({ locale, viewport })
  const page = await context.newPage()
  await page.goto("/admin/login")
  await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
  await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin(\/)?$/, { timeout: 20_000 })
  return { context, page }
}

test.describe("W4-20 admin polish screenshots", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  // ── Desktop 1440 ─────────────────────────────────────────────────────

  test("1440 login page", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto("/admin/login")
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-login-1440.png", fullPage: false })
  })

  test("1440 dashboard ES (default)", async ({ browser }) => {
    // Use es-ES locale context so Accept-Language header sends Spanish in CI.
    const { context, page } = await loginInContext(browser, DESKTOP, "es-ES")
    try {
      await page.waitForTimeout(1500) // let RSC stream settle
      await page.screenshot({ path: "e2e/__screenshots__/w4-20-dashboard-es-1440.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  test("1440 dashboard EN (switched)", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await login(page)
    // Switch admin language to EN via URL param (Payload honours ?lng=en)
    await page.goto("/admin?lng=en")
    await page.waitForURL(/\/admin/, { timeout: 10_000 })
    await page.waitForTimeout(1500)
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-dashboard-en-1440.png", fullPage: true })
  })

  /**
   * 1440 nav expanded — click hamburger to open sidebar, then screenshot.
   * Nav is collapsed by default even at desktop width in this Payload setup.
   * Verifies: purple active pill, group labels, Nunito font, no stray bars.
   */
  test("1440 nav expanded", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, DESKTOP, "es-ES")
    try {
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(500)
      // At 1440px the locale-switcher button appears first in DOM order inside
      // .app-header; the nav toggle (hamburger) is visually top-left, the
      // leftmost button in the header. Sort buttons by x-position and click
      // the one with left < 200px.
      const clicked = await page.evaluate(() => {
        const header = document.querySelector(".app-header")
        if (!header) return false
        const btns = Array.from(header.querySelectorAll("button"))
        btns.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        const target = btns.find((b) => b.getBoundingClientRect().left < 200)
        if (target) { ; (target as HTMLElement).click(); return true }
        return false
      })
      if (clicked) await page.waitForTimeout(600) // slide-in animation
      // Scroll nav to top so group headings are visible
      await page.evaluate(() => {
        const nav = document.querySelector(".nav__scroll")
        if (nav) nav.scrollTop = 0
      })
      await page.waitForTimeout(200)
      await page.screenshot({ path: "e2e/__screenshots__/w4-20-nav-expanded-1440.png", fullPage: false })
    } finally {
      await context.close()
    }
  })

  test("1440 courses list", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await login(page)
    await page.goto("/admin/collections/courses")
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-courses-1440.png", fullPage: true })
  })

  test("1440 course edit (first)", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await login(page)
    await page.goto("/admin/collections/courses")
    await page.waitForLoadState("networkidle")
    // Click first row link
    const firstLink = page.locator("table tbody tr td a").first()
    const href = await firstLink.getAttribute("href").catch(() => null)
    if (!href) {
      // No records — skip gracefully
      test.skip()
      return
    }
    await page.goto(href)
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-course-edit-1440.png", fullPage: true })
  })

  test("1440 sessions list", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await login(page)
    await page.goto("/admin/collections/sessions")
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-sessions-1440.png", fullPage: true })
  })

  test("1440 session edit (first)", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await login(page)
    await page.goto("/admin/collections/sessions")
    await page.waitForLoadState("networkidle")
    // W6-03: a row opens the class panel; the edit screen is reached from the class id on the row.
    const id = await page.locator("table tbody tr .cff-rowlink").first().getAttribute("data-class-id").catch(() => null)
    if (!id) {
      test.skip()
      return
    }
    await page.goto(`/admin/collections/sessions/${id}`)
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-session-edit-1440.png", fullPage: true })
  })

  // ── Mobile 390 ───────────────────────────────────────────────────────

  test("390 login page", async ({ page }) => {
    await page.setViewportSize(MOBILE)
    await page.goto("/admin/login")
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-login-390.png", fullPage: false })
  })

  test("390 dashboard ES (default)", async ({ browser }) => {
    // Use es-ES locale context so CI browser sends Spanish Accept-Language header.
    const { context, page } = await loginInContext(browser, MOBILE, "es-ES")
    try {
      await page.waitForTimeout(1500)
      await page.screenshot({ path: "e2e/__screenshots__/w4-20-dashboard-es-390.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  test("390 nav open", async ({ browser }) => {
    // Uses es-ES context so expanded nav shows Spanish strings.
    const { context, page } = await loginInContext(browser, MOBILE, "es-ES")
    try {
      await page.waitForTimeout(1000)
      // W6-02: no hamburger. The phone's bottom bar has a "More" tab that opens the full menu.
      const more = page.locator("nav.cff-tabs").getByRole("link", { name: /^(Más|More)$/ })
      await more.waitFor({ state: "visible", timeout: 5000 })
      await more.click()
      await page.waitForURL(/\/admin\/more/)
      await page.screenshot({ path: "e2e/__screenshots__/w4-20-nav-open-390.png", fullPage: false })
    } finally {
      await context.close()
    }
  })

  test("390 courses list", async ({ page }) => {
    await page.setViewportSize(MOBILE)
    await login(page)
    await page.goto("/admin/collections/courses")
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-courses-390.png", fullPage: true })
  })
})

test.describe("Session list and detail in both admin languages", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  for (const language of ["en", "es"] as const) {
    const english = language === "en"
    const weekday = english ? /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/i : /\b(lun|mar|mié|jue|vie|sáb|dom)/i
    for (const viewport of [MOBILE, DESKTOP]) {
      test(`${language} sessions at ${viewport.width}px`, async ({ page, baseURL }) => {
        await page.setViewportSize(viewport)
        await page.context().addCookies([{ name: "payload-lng", value: language, url: baseURL! }])
        await login(page)
        // W6-03: the Classes list replaced Payload's table. Use the first filter that has a class.
        let id: string | null = null
        for (const filter of ["upcoming", "past"]) {
          await page.goto(`/admin/collections/sessions?filter=${filter}`)
          id = await page.locator(".cff-rowlink").first().getAttribute("data-class-id", { timeout: 3000 }).catch(() => null)
          if (id) break
        }
        test.skip(!id, "no class in the database")
        await expect(page.locator("main h1")).toHaveText(english ? "Classes" : "Clases")
        const list = page.locator("table.cff-table")
        if (viewport.width >= 768) await expect(list.locator("thead")).toContainText(english ? "Date" : "Fecha")
        const prefix = `e2e/__screenshots__/w4-20-sessions-${language}-${viewport.width}`
        await page.screenshot({ path: `${prefix}-list.png`, fullPage: true })

        await page.goto(`/admin/collections/sessions/${id}`)
        await expect(page.getByTestId("session-doc-title")).toContainText(weekday)
        await expect(page.locator("#field-status")).toBeVisible()
        await page.screenshot({ path: `${prefix}-detail.png`, fullPage: true })
      })
    }
  }
})

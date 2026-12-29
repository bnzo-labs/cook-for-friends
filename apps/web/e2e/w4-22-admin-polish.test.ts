import type { Browser, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/**
 * W4-22: admin CRM polish screenshots.
 *
 * Captures at 1440×900 and 390×844 for:
 *   - Login page
 *   - Dashboard (ES + EN, 1440 + 390)
 *   - Courses list (ES: hub-style header, filter pills, sidebar persistent at 1440)
 *   - Course edit — 5 tabs (Contenido, Precio, SEO, Sesiones, Materiales)
 *   - Sessions list
 *   - Session edit w/ participants table
 *   - Orders list
 *   - Empty list (discount-codes — likely empty in CI seed)
 *
 * Screenshots land in e2e/__screenshots__/w4-22-*.png.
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

test.describe("W4-22 admin CRM polish screenshots", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  // ── Login ────────────────────────────────────────────────────────────

  test("w4-22: login 1440", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto("/admin/login")
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-22-login-1440.png" })
  })

  test("w4-22: login 390", async ({ page }) => {
    await page.setViewportSize(MOBILE)
    await page.goto("/admin/login")
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-22-login-390.png" })
  })

  // ── Dashboard ────────────────────────────────────────────────────────

  test("w4-22: dashboard ES 1440", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, DESKTOP, "es-ES")
    try {
      await page.waitForTimeout(1500)
      await page.screenshot({ path: "e2e/__screenshots__/w4-22-dashboard-es-1440.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  test("w4-22: dashboard EN 1440", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await login(page)
    await page.goto("/admin?lng=en")
    await page.waitForTimeout(1500)
    await page.screenshot({ path: "e2e/__screenshots__/w4-22-dashboard-en-1440.png", fullPage: true })
  })

  test("w4-22: dashboard ES 390", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, MOBILE, "es-ES")
    try {
      await page.waitForTimeout(1500)
      await page.screenshot({ path: "e2e/__screenshots__/w4-22-dashboard-es-390.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  // ── Courses list (item 4: sidebar at 1440 no hamburger click needed) ──

  test("w4-22: courses list ES 1440 — sidebar persistent", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, DESKTOP, "es-ES")
    try {
      await page.goto("/admin/collections/courses")
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(800)
      // Item 4 check: sidebar nav should be visible without clicking hamburger
      const nav = page.locator("nav.cff-nav") // W6-02: the calendar frame's menu
      await expect(nav).toBeVisible()
      await page.screenshot({ path: "e2e/__screenshots__/w4-22-courses-list-es-1440.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  test("w4-22: courses list ES 390 — hamburger works", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, MOBILE, "es-ES")
    try {
      await page.goto("/admin/collections/courses")
      await page.waitForLoadState("networkidle")
      await page.screenshot({ path: "e2e/__screenshots__/w4-22-courses-list-es-390.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  // ── Course edit — 5 tabs ─────────────────────────────────────────────

  test("w4-22: course edit tabs 1440", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, DESKTOP, "es-ES")
    try {
      await page.goto("/admin/collections/courses")
      await page.waitForLoadState("networkidle")
      // Payload list rows are not clickable; only the first-column cell link navigates
      // (same pattern as w4-20-admin-redesign).
      const href = await page.locator("table tbody tr td a").first().getAttribute("href")
      expect(href).toMatch(/\/admin\/collections\/courses\/[^/]+$/)
      await page.goto(href!)
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(600)
      await page.screenshot({ path: "e2e/__screenshots__/w4-22-course-edit-tab1-1440.png", fullPage: true })

      // Click each subsequent tab
      const tabs = page.locator("[role='tab'], .tabs__tab-button, button[data-tab]")
      const tabCount = await tabs.count()
      for (let i = 1; i < Math.min(tabCount, 5); i++) {
        await tabs.nth(i).click()
        await page.waitForTimeout(400)
        await page.screenshot({ path: `e2e/__screenshots__/w4-22-course-edit-tab${i + 1}-1440.png`, fullPage: true })
      }
    } finally {
      await context.close()
    }
  })

  // ── Sessions list ────────────────────────────────────────────────────

  test("w4-22: sessions list ES 1440", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, DESKTOP, "es-ES")
    try {
      await page.goto("/admin/collections/sessions")
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(800)
      await page.screenshot({ path: "e2e/__screenshots__/w4-22-sessions-list-es-1440.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  test("w4-22: sessions list ES 390", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, MOBILE, "es-ES")
    try {
      await page.goto("/admin/collections/sessions")
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(600)
      await page.screenshot({ path: "e2e/__screenshots__/w4-22-sessions-list-es-390.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  // ── Session edit w/ participants ─────────────────────────────────────

  test("w4-22: session edit with participants 1440", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, DESKTOP, "es-ES")
    try {
      await page.goto("/admin/collections/sessions")
      await page.waitForLoadState("networkidle")
      // W6-03: a row opens the class panel, so the edit screen is reached from the class id on the row.
      const firstRow = page.locator("table tbody tr .cff-rowlink").first()
      const hasRows = (await firstRow.count()) > 0
      if (!hasRows) {
        // No sessions — screenshot empty state instead
        await page.screenshot({ path: "e2e/__screenshots__/w4-22-session-edit-1440.png", fullPage: true })
      } else {
        const id = await firstRow.getAttribute("data-class-id")
        expect(id).toMatch(/^\d+$/)
        await page.goto(`/admin/collections/sessions/${id}`)
        await page.waitForLoadState("networkidle")
        await page.waitForTimeout(1000)
        await page.screenshot({ path: "e2e/__screenshots__/w4-22-session-edit-1440.png", fullPage: true })
      }
    } finally {
      await context.close()
    }
  })

  // ── Orders list ──────────────────────────────────────────────────────

  test("w4-22: orders list ES 1440", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, DESKTOP, "es-ES")
    try {
      await page.goto("/admin/collections/orders")
      // W6-03b: the Orders list is the shared list with one title; its own checks are in w6-03b.
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(Pedidos|Orders)$/)
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(800)
      await page.screenshot({ path: "e2e/__screenshots__/w4-22-orders-list-es-1440.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  // ── Empty list (discount-codes expected empty in CI) ─────────────────

  test("w4-22: empty list (discount-codes) ES 1440", async ({ browser }) => {
    const { context, page } = await loginInContext(browser, DESKTOP, "es-ES")
    try {
      await page.goto("/admin/collections/discount-codes")
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(800)
      await page.screenshot({ path: "e2e/__screenshots__/w4-22-empty-list-es-1440.png", fullPage: true })
    } finally {
      await context.close()
    }
  })

  test("w4-22: empty list (discount-codes) EN 1440", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await login(page)
    await page.goto("/admin/collections/discount-codes?lng=en")
    await page.waitForLoadState("networkidle")
    await page.waitForTimeout(800)
    await page.screenshot({ path: "e2e/__screenshots__/w4-22-empty-list-en-1440.png", fullPage: true })
  })
})

import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/**
 * W4-20: admin polish + EN/ES admin UI screenshots.
 *
 * Captures screenshots at 1440×900 and 390×844 for:
 *   - Login page
 *   - Dashboard (ES default + EN switch)
 *   - Nav open at 390
 *   - Courses list
 *   - Course edit (first record)
 *   - Sessions list
 *   - Session edit (first record)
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

test.describe("W4-20 admin polish screenshots", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  // ── Desktop 1440 ─────────────────────────────────────────────────────

  test("1440 login page", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto("/admin/login")
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-login-1440.png", fullPage: false })
  })

  test("1440 dashboard ES (default)", async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await login(page)
    await page.waitForTimeout(1500) // let RSC stream settle
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-dashboard-es-1440.png", fullPage: true })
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
    const firstLink = page.locator("table tbody tr td a").first()
    const href = await firstLink.getAttribute("href").catch(() => null)
    if (!href) {
      test.skip()
      return
    }
    await page.goto(href)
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

  test("390 dashboard ES (default)", async ({ page }) => {
    await page.setViewportSize(MOBILE)
    await login(page)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-dashboard-es-390.png", fullPage: true })
  })

  test("390 nav open", async ({ page }) => {
    await page.setViewportSize(MOBILE)
    await login(page)
    await page.waitForTimeout(1000)
    // Try to open the mobile nav hamburger
    const hamburger = page.locator("[aria-label*='menu'], [aria-label*='nav'], button[class*='hamburger'], button[class*='nav-toggle']").first()
    const visible = await hamburger.isVisible({ timeout: 3000 }).catch(() => false)
    if (visible) await hamburger.click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-nav-open-390.png", fullPage: false })
  })

  test("390 courses list", async ({ page }) => {
    await page.setViewportSize(MOBILE)
    await login(page)
    await page.goto("/admin/collections/courses")
    await page.waitForLoadState("networkidle")
    await page.screenshot({ path: "e2e/__screenshots__/w4-20-courses-390.png", fullPage: true })
  })
})

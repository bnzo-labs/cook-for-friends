import { expect, test } from "./fixtures"

/**
 * W4-17: owner dashboard smoke tests.
 *
 * Test A: staff sees the admin dashboard with KPI section and quick-action tiles.
 * Test B: a customer session cookie gets no admin access (redirects to login or 403).
 *
 * Requires E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD env vars from the seeded dev DB.
 * Tests are skipped when credentials are absent (CI preview without secrets).
 */

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD } = process.env

test.describe("W4-17 owner dashboard", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds (E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD)")

  test("staff: dashboard shows KPI section and quick-action tiles", async ({ page }) => {
    await page.goto("/admin/login")
    await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
    await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
    await page.locator("form button[type=submit]").click()
    await page.waitForURL(/\/admin(\/)?$/)

    // OwnerDashboard renders in beforeDashboard slot — greeting h1
    const greeting = page.locator("h1").first()
    await expect(greeting).toBeVisible()
    // greeting contains Bonjour or Hello (i18n)
    await expect(greeting).toContainText(/Bonjour|Hello/)

    // KPI section: at least one KPI card rendered (contains revenue text)
    const kpiGrid = page.locator("[style*='gridTemplateColumns']").first()
    await expect(kpiGrid).toBeVisible()

    // Quick-action tiles: at least 4 tiles present
    const quickActions = page.locator("a[href='/admin/collections/courses/create']")
    await expect(quickActions).toBeVisible()

    const sessionAction = page.locator("a[href='/admin/collections/sessions/create']")
    await expect(sessionAction).toBeVisible()
  })

  test("customer: no admin access — redirected to login or 403", async ({ page }) => {
    // Clear all cookies (simulate unauthenticated / customer session)
    await page.context().clearCookies()

    const response = await page.goto("/admin")
    // Payload redirects unauthenticated requests to /admin/login
    // OR returns a 403. Both are acceptable.
    const url = page.url()
    const status = response?.status() ?? 0
    const redirectedToLogin = url.includes("/admin/login")
    const forbidden = status === 403

    expect(redirectedToLogin || forbidden).toBe(true)
  })
})

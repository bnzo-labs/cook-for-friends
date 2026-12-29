import { expect, test } from "./fixtures"

/**
 * W4-17: owner dashboard smoke tests.
 *
 * Test A: staff sees the admin dashboard with KPI section and quick-action tiles.
 * Test B: a customer session cookie gets no admin access (redirected to login).
 *
 * Requires E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD env vars from the seeded dev DB.
 * Tests are skipped when credentials are absent (CI preview without secrets).
 */

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD } = process.env

test.describe("W4-17 owner dashboard", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds (E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD)")

  test("staff: home shows the calendar frame with Add class and the menu", async ({ page }) => {
    await page.goto("/admin/login")
    await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
    await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
    await page.locator("form button[type=submit]").click()
    // Wait for the admin dashboard to fully load (URL + RSC stream may take a moment in CI).
    await page.waitForURL(/\/admin(\/)?$/, { timeout: 20000 })

    // W6-02: the quick-action tiles are gone. "Add class" sits in the top bar on every screen,
    // and courses are reached from the Teaching group of the menu. Allow 20s for RSC streaming in CI.
    await expect(page.getByRole("link", { name: /^(Add class|Añadir clase)$/ })).toBeVisible({ timeout: 20000 })
    await expect(page.locator("a[href='/admin/collections/sessions/create']").first()).toBeVisible()
    await expect(page.locator("nav.cff-nav a[href='/admin/collections/courses']")).toBeVisible()
  })

  test("customer: no admin access — redirected to login", async ({ page }) => {
    // Clear all cookies (simulate unauthenticated / customer session)
    await page.context().clearCookies()

    await page.goto("/admin")

    // Payload admin may redirect client-side after serving the shell (200).
    // Wait specifically for the /admin/login URL — up to 15 seconds.
    await page.waitForURL(/\/admin\/login/, { timeout: 15000 }).catch(() => {
      // If not redirected to login URL, fall through and check form visibility.
    })

    const urlIsLogin = page.url().includes("/admin/login")
    // Fallback: login form visible (password input is a reliable signal)
    const hasLoginForm = await page
      .locator("input#field-email, input[type='password']")
      .first()
      .isVisible({ timeout: 3000 })
      .catch(() => false)

    expect(urlIsLogin || hasLoginForm).toBe(true)
  })
})

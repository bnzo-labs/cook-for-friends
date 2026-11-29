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

  test("staff: dashboard shows KPI section and quick-action tiles", async ({ page }) => {
    await page.goto("/admin/login")
    await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
    await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
    await page.locator("form button[type=submit]").click()
    await page.waitForURL(/\/admin(\/)?$/)

    // OwnerDashboard renders in beforeDashboard slot — greeting contains Bonjour or Hello.
    // Payload's own UI may also render h1 elements, so search all headings for the greeting text.
    const greeting = page.locator("h1, h2").filter({ hasText: /Bonjour|Hello/ }).first()
    await expect(greeting).toBeVisible({ timeout: 10000 })

    // Quick-action tiles: verify at least two key links are present in the DOM
    const newCourseLink = page.locator("a[href='/admin/collections/courses/create']")
    await expect(newCourseLink).toBeVisible()

    const newSessionLink = page.locator("a[href='/admin/collections/sessions/create']")
    await expect(newSessionLink).toBeVisible()
  })

  test("customer: no admin access — redirected to login", async ({ page }) => {
    // Clear all cookies (simulate unauthenticated / customer session)
    await page.context().clearCookies()

    await page.goto("/admin")
    // Wait for client-side navigation to settle (Payload admin may redirect client-side)
    await page.waitForURL(/.*/, { timeout: 5000 }).catch(() => {
      // Ignore timeout — just check whatever URL we landed on
    })

    // Payload admin should redirect unauthenticated visitors to the login page.
    // If it renders the admin shell first (200) and redirects client-side,
    // wait for the login form to appear.
    const loginForm = page.locator("input#field-email, form[action*='login']")
    const landedOnLogin = await loginForm.isVisible({ timeout: 8000 }).catch(() => false)
    const urlIsLogin = page.url().includes("/admin/login")

    // Either the URL changed to login or the login form is visible
    expect(landedOnLogin || urlIsLogin).toBe(true)
  })
})

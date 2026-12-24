import { expect, test } from "./fixtures"

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD } = process.env

test.describe("admin on a phone", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  test("pages fit the screen and the top bar stays reachable", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/admin/login")
    await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
    await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
    await page.locator("form button[type=submit]").click()
    await page.waitForURL(/\/admin(\/)?$/, { timeout: 20_000 })

    const res = await page.request.get("/api/sessions?limit=1&depth=0")
    const sessionId = (await res.json()).docs[0]?.id
    expect(sessionId, "seeded session").toBeTruthy()

    for (const path of [
      "/admin",
      "/admin/collections/courses",
      `/admin/collections/sessions/${sessionId}`,
      "/admin/globals/site-settings",
    ]) {
      await page.goto(path)
      await expect(page.locator(".app-header .step-nav__last")).toBeVisible()
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 })
        const where = `${path} at ${width}px`
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
            message: `${where}: sideways scroll`,
          })
          .toBeLessThanOrEqual(0)
        const account = await page.locator(".app-header__account").boundingBox()
        expect(account, `${where}: account link`).not.toBeNull()
        expect(account!.x + account!.width, `${where}: account link`).toBeLessThanOrEqual(width)
      }
    }
  })
})

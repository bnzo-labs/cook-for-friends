import { expect, test, type Page } from "./fixtures"

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD } = process.env

/** The element's box must sit fully inside the screen width. */
async function insideScreen(page: Page, selector: string, width: number, message: string) {
  const box = await page.locator(selector).first().boundingBox()
  expect(box, `${message}: found`).not.toBeNull()
  expect(box!.x, `${message}: left edge`).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width, `${message}: right edge`).toBeLessThanOrEqual(width)
}

test.describe("admin on a phone", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  // Was: the breadcrumb and avatar of Payload's bar on Home. The new frame has one bar of its own:
  // "Add class" and the bottom bar must be on screen; on lists and forms the content language
  // switch (kept from Payload's bar) must be too.
  test("pages fit the screen, with Add class, the bottom bar and the language switch reachable", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/admin/login")
    await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
    await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
    await page.locator("form button[type=submit]").click()
    await page.waitForURL(/\/admin(\/)?$/, { timeout: 20_000 })

    const res = await page.request.get("/api/sessions?limit=1&depth=0")
    const sessionId = (await res.json()).docs[0]?.id
    expect(sessionId, "seeded session").toBeTruthy()

    const pages: { path: string; switcher: boolean; main: boolean }[] = [
      { path: "/admin", switcher: false, main: true },
      { path: "/admin/revenue", switcher: false, main: false },
      { path: "/admin/more", switcher: false, main: false },
      { path: "/admin/collections/courses", switcher: true, main: true },
      { path: `/admin/collections/sessions/${sessionId}`, switcher: true, main: false },
      { path: "/admin/globals/site-settings", switcher: true, main: false },
    ]
    for (const { path, switcher, main } of pages) {
      await page.goto(path)
      await expect(page.locator(".cff-add")).toHaveCount(main ? 1 : 0)
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 })
        const where = `${path} at ${width}px`
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
            message: `${where}: sideways scroll`,
          })
          .toBeLessThanOrEqual(0)
        if (main) await insideScreen(page, ".cff-add", width, `${where}: main button`)
        await expect(page.locator(".cff-tabs"), `${where}: bottom bar`).toBeVisible()
        await insideScreen(page, ".cff-tabs", width, `${where}: bottom bar`)
        if (switcher) await insideScreen(page, ".app-header__localizer", width, `${where}: content language switch`)
      }
    }
  })
})

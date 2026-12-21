import { test, expect } from "./fixtures"
import path from "node:path"

/**
 * W4-25: language switch keeps the translated slug; other-locale slugs redirect.
 * Needs the seeded courses (`pain-au-levain` / `sourdough-bread`).
 * Screenshots: W425_SCREENSHOTS=1 pnpm test:e2e e2e/w4-25-locale-slug.test.ts
 */

const SHOT_DIR = path.join(process.cwd(), "e2e", "__screenshots__", "w4-25")

test.describe("W4-25 locale slug", () => {
  test("FR course detail → EN switch lands on the English slug", async ({ page }) => {
    await page.goto("/fr/cours/pain-au-levain")
    const link = page.getByRole("link", { name: /switch to english/i }).first()
    await expect(link).toHaveAttribute("href", "/en/courses/sourdough-bread")
    await link.click()
    await expect(page).toHaveURL(/\/en\/courses\/sourdough-bread$/)
    await expect(page.locator("h1")).toBeVisible()
  })

  test("course detail renders each session once", async ({ page }) => {
    await page.goto("/fr/cours/pain-au-levain")
    await expect(page.locator("main h1")).toHaveCount(1)
    const ids = await page
      .locator("[data-session-id]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-session-id")))
    expect(new Set(ids).size).toBe(ids.length)
  })

  test("EN course detail → FR switch lands on the French slug", async ({ page }) => {
    await page.goto("/en/courses/sourdough-bread")
    const link = page.getByRole("link", { name: /passer en français/i }).first()
    await expect(link).toHaveAttribute("href", "/fr/cours/pain-au-levain")
  })

  test("French slug under /en redirects to the English slug", async ({ page }) => {
    const res = await page.goto("/en/courses/pain-au-levain")
    expect(res?.status()).toBe(200)
    await expect(page).toHaveURL(/\/en\/courses\/sourdough-bread$/)
  })

  test("unknown slug still 404s", async ({ page }) => {
    const res = await page.goto("/en/courses/does-not-exist")
    expect(res?.status()).toBe(404)
  })

  test("pages without a slug keep the plain switch", async ({ page }) => {
    await page.goto("/fr/cours")
    const link = page.getByRole("link", { name: /switch to english/i }).first()
    await expect(link).toHaveAttribute("href", "/en/courses")
  })

  test("screenshots of list and detail", async ({ page }, testInfo) => {
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const [name, url] of [
        ["fr-list", "/fr/cours"],
        ["en-list", "/en/courses"],
        ["fr-detail", "/fr/cours/pain-au-levain"],
        ["en-detail", "/en/courses/sourdough-bread"],
      ] as const) {
        await page.goto(url)
        const file = path.join(SHOT_DIR, `${name}-${width}.png`)
        await page.screenshot({ path: file, fullPage: true })
        await testInfo.attach(`${name}-${width}`, { path: file, contentType: "image/png" })
      }
    }
  })
})

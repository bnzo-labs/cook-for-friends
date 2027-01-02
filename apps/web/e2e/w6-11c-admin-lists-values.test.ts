import { expect, test, type Page } from "./fixtures"

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD } = process.env

/**
 * W6-11c: filters with counts on Courses and Comments, and values a person can read on Discount
 * codes, Courses and Lessons. Payload's own title and labels show for a moment before ours: every
 * check waits (`toHaveText`, `toContainText`, `toHaveCount`), never one read. Needs a seeded
 * database and staff login, so only CI runs it. Discount expiry dates are Montréal time
 * (America/Toronto), shown the same way as the dates in Orders.
 */

type Lang = "es" | "en"

async function login(page: Page, baseURL: string, lang: Lang = "en") {
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
  await page.goto("/admin/login")
  await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
  await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin(\/)?$/, { timeout: 20_000 })
}

const tabs = (page: Page) => page.locator(".cff-listhead__filters button")
const current = (page: Page) => page.locator(".cff-listhead__filters button.is-current")
const cells = (page: Page, name: string) => page.locator(`.collection-list table tbody td.cell-${name}`)

test.describe("admin lists: filters with counts, values a person can read", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  test("Courses: one row of filters, each with a count", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/admin/collections/courses")
    await expect(tabs(page)).toHaveCount(4)
    await expect(tabs(page).nth(0)).toHaveText(/^All \d+$/)
    await expect(tabs(page).nth(1)).toHaveText(/^Draft \d+$/)
    await expect(tabs(page).nth(2)).toHaveText(/^Published \d+$/)
    await expect(tabs(page).nth(3)).toHaveText(/^Archived \d+$/)
    await expect
      .poll(async () => new Set(await tabs(page).evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))).size)
      .toBe(1)
    await tabs(page).nth(1).click()
    await expect(page).toHaveURL(/where%5Bstatus%5D%5Bequals%5D=draft/)
    await expect(current(page)).toHaveText(/^Draft \d+$/)
  })

  test("Comments opens on the waiting ones, and All shows every comment", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.goto("/admin/collections/comments")
    await expect(page).toHaveURL(/where%5Bstatus%5D%5Bequals%5D=pending/)
    await expect(current(page)).toHaveText(/^Waiting \d+$/)
    await expect(tabs(page)).toHaveCount(4)
    await tabs(page).nth(0).click()
    await expect(page).toHaveURL(/where%5Bstatus%5D%5Bexists%5D=true/)
    // Choosing All stays on All: it does not bounce back to the waiting ones.
    await expect(current(page)).toHaveText(/^All \d+$/)
    await expect(page).toHaveURL(/exists/)
    // No language row on a list with no translated text.
    await expect(page.locator(".template-default .app-header")).toBeHidden()
  })

  test("Discount codes: amounts, percents and Yes / No, never raw numbers", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.goto("/admin/collections/discount-codes")
    await expect(page.locator(".collection-list table tbody tr").first()).toBeVisible()
    await expect(cells(page, "active").first()).toHaveText(/^(Yes|No)$/)
    await expect(cells(page, "value").first()).toHaveText(/^(\d+%|\$[\d,]+\.\d{2})$/)
    await expect(page.locator(".collection-list table tbody")).not.toContainText(/\b(true|false)\b/)
  })

  test("Courses show prices as dollars, in Spanish and English", async ({ page, baseURL }) => {
    await login(page, baseURL!, "es")
    await page.goto("/admin/collections/courses")
    await expect(cells(page, "priceDollars").first()).toHaveText(/^(\$[\d,]+\.\d{2}|Sin precio)$/)
    await page.context().addCookies([{ name: "payload-lng", value: "en", url: baseURL! }])
    await page.goto("/admin/collections/courses")
    await expect(cells(page, "priceDollars").first()).toHaveText(/^(\$[\d,]+\.\d{2}|No price)$/)
  })

  test("Lessons: labels in Spanish, rows grouped by course then order", async ({ page, baseURL }) => {
    await login(page, baseURL!, "es")
    await page.goto("/admin/collections/lessons")
    for (const name of [/^Título$/, /^Orden$/, /^Vista previa gratuita$/]) {
      await expect(page.locator(".collection-list th").filter({ hasText: name })).toHaveCount(1)
    }
    await expect(cells(page, "isPreview").first()).toHaveText(/^(Sí|No)$/)
    // Inside one course the order never goes down.
    await expect
      .poll(async () => {
        const rows = await page.locator(".collection-list table tbody tr").evaluateAll((trs) =>
          trs.map((tr) => ({
            course: tr.querySelector("td.cell-course")?.textContent ?? "",
            order: Number(tr.querySelector("td.cell-order")?.textContent ?? "0"),
          })),
        )
        return rows.every((r, i) => i === 0 || rows[i - 1]!.course !== r.course || rows[i - 1]!.order <= r.order)
      })
      .toBe(true)
  })

  test("no sideways scroll on the four lists at every width", async ({ page, baseURL }) => {
    test.setTimeout(180_000)
    await login(page, baseURL!)
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const path of ["courses", "comments", "discount-codes", "lessons"]) {
        await page.goto(`/admin/collections/${path}`)
        await expect(page.locator(".collection-list").first()).toBeVisible()
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: `${path} at ${width}px` })
          .toBeLessThanOrEqual(0)
      }
    }
  })
})

import { expect, test, type Page, type TestInfo } from "./fixtures"
import { getTestPayload } from "../test/integration"

test.skip(!process.env.TEST_DATABASE_URL, "requires a seeded throwaway database")

async function capture(page: Page, info: TestInfo, name: string) {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await info.attach(name + "-" + width, {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    })
  }
}

test("owner saves order settings across tabs and reloads", async ({ page, baseURL }, info) => {
  const payload = await getTestPayload()
  const slug = "dessert-settings"
  const before = await payload.findGlobal({ slug, locale: "fr", fallbackLocale: false })
  const { pickupWindows, pickupAddress, notifyEmail } = before
  await page.goto("/admin/login")
  await page.locator("#field-email").fill(process.env.E2E_STAFF_EMAIL!)
  await page.locator("#field-password").fill(process.env.E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)
  await page.context().addCookies([{ name: "payload-lng", value: "en", url: baseURL! }])

  await page.goto("/admin/globals/site-settings")
  await expect(page.getByText("Charge taxes (GST/QST)", { exact: true })).toBeVisible()
  await capture(page, info, "site-settings")
  try {
    await payload.updateGlobal({ slug, locale: "fr", data: { pickupAddress: "Adresse à confirmer" } })
    await page.goto("/admin/globals/dessert-settings?locale=fr")
    await expect(page.locator("[data-settings-warnings]")).toContainText("FR")
    const tab = (name: string) => page.locator(".tabs-field__tabs").getByText(name, { exact: true }).click()
    await tab("Orders")
    const email = page.locator("#field-notifyEmail")
    await expect(email).toBeVisible()
    await capture(page, info, "dessert-settings")
    await email.fill("new-orders@example.org")
    await tab("Pickup")
    const address = page.locator("#field-pickupAddress")
    const label = page.locator("#field-pickupWindows__0__label")
    await address.fill("123 Test Street")
    await label.fill("Retrait du jour")
    const saved = page.waitForResponse(r => r.url().includes("/api/globals/dessert-settings") && ["POST", "PATCH"].includes(r.request().method()))
    await page.locator("#action-save").click()
    expect((await saved).ok()).toBe(true)
    await page.reload()
    await tab("Orders")
    await expect(email).toHaveValue("new-orders@example.org")
    await tab("Pickup")
    await expect(address).toHaveValue("123 Test Street")
    await expect(label).toHaveValue("Retrait du jour")
  } finally {
    await payload.updateGlobal({ slug, locale: "fr", data: { pickupWindows, pickupAddress, notifyEmail: notifyEmail ?? null } })
  }
})

for (const locale of ["fr", "en"]) {
  test("no tax copy on classes and booking cart in " + locale, async ({ page }) => {
    const list = locale === "fr" ? "/fr/cours" : "/en/courses"
    const noTaxes = () => expect(page.locator("main")).not.toContainText(/\b(taxes|tax|GST|QST|TPS|TVQ)\b/i, { useInnerText: true })
    await page.goto(list)
    await expect(page.locator('main a[href*="' + list + '/"]').first()).toBeVisible()
    await noTaxes()
    await page.goto(list + (locale === "fr" ? "/pain-au-levain" : "/sourdough-bread"))
    const book = page.locator("[data-session-id] a").first()
    await expect(book).toBeVisible()
    await noTaxes()
    await book.click()
    await expect(page.locator("#booking-alert")).toBeAttached()
    await noTaxes()
  })
}

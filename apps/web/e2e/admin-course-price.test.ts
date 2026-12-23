import { expect, test } from "./fixtures"

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD } = process.env

test.use({ locale: "en-US" })

test("a new course saves a decimal comma as cents in an English browser", async ({ page }) => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff credentials")
  await page.goto("/admin/login")
  await page.locator("#field-email").fill(E2E_STAFF_EMAIL!)
  await page.locator("#field-password").fill(E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)

  await page.goto("/admin/collections/courses/create")
  await page.locator("#field-title").fill("Decimal price test")
  await page.locator("#field-slug").fill(`decimal-price-${crypto.randomUUID()}`)
  await page.getByText(/^(Price & format|Precio y formato)$/i).click()
  await page.locator("#field-format input").first().press("ArrowDown")
  await page.keyboard.press("Enter")
  const price = page.locator("#field-priceDollars")
  await price.pressSequentially("45,50")
  await expect(price).toHaveValue("45,50")
  await page.locator("#action-save-draft").click()
  await page.waitForURL(/\/admin\/collections\/courses\/\d+/)
  const id = new URL(page.url()).pathname.split("/").at(-1)
  const endpoint = `/api/courses/${id}`
  try {
    const saved = await page.request.get(`${endpoint}?draft=true&depth=0`)
    expect(saved.ok()).toBe(true)
    expect(await saved.json()).toMatchObject({ price: 4550 })
  } finally {
    await page.request.delete(endpoint)
  }
})

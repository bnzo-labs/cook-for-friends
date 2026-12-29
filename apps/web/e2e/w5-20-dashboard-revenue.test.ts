import { fetchRevenueStats } from "../src/admin/views/dashboard-data"
import { getTestPayload, uid } from "../test/integration"
import { expect, test } from "./fixtures"

test.skip(!process.env.TEST_DATABASE_URL, "requires a throwaway database")

test("both revenue rows include class and dessert sales", async ({ page, baseURL }, info) => {
  test.setTimeout(150000)
  const payload = await getTestPayload()
  await page.goto("/admin/login")
  await page.locator("#field-email").fill(process.env.E2E_STAFF_EMAIL!)
  await page.locator("#field-password").fill(process.env.E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)
  await page.context().addCookies([{ name: "payload-lng", value: "en", url: baseURL! }])

  const [course] = (await payload.find({ collection: "courses", limit: 1, depth: 0 })).docs
  if (!course) throw new Error("Dashboard revenue test requires a seeded course")
  const before = await fetchRevenueStats(payload, true)
  expect(before.classesOnly).toBe(false)
  const key = uid()
  const now = new Date().toISOString()
  const email = "revenue@example.com"
  const order = await payload.create({
    collection: "orders",
    data: {
      number: "C-" + key, email, locale: "en", status: "paid", paidAt: now,
      items: [{ course: course.id, quantity: 1, unitAmount: 2500 }],
      subtotal: 2500, discountTotal: 0, taxGst: 0, taxQst: 0, total: 2500, currency: "cad",
    },
  })
  let dessertId: number | undefined
  try {
    const dessert = await payload.create({
      collection: "dessert-orders",
      data: {
        number: "D-" + key, cartToken: key, status: "completed", reservedUntil: now,
        name: "Dashboard test", email, phone: "+15145550100", locale: "en",
        lines: [{ dessertId: 1, variantId: "small", name: "Tart", flavour: "Pear", quantity: 1, unitPrice: 1000 }],
        method: "pickup", date: now.slice(0, 10), window: { key: "am", label: "Morning", start: "09:00", end: "10:00" },
        deliveryFee: 0, taxGst: 0, taxQst: 0, total: 1000,
      },
    })
    dessertId = dessert.id
    // W6-02: the revenue figures moved from the home page to /admin/revenue.
    await page.goto("/admin/revenue")
    const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" })
    for (const period of ["week", "month"] as const) {
      const row = page.getByTestId(`revenue-${period}`)
      await expect(row.getByText(money.format((before[`${period}Total`] + 3500) / 100), { exact: true })).toBeVisible()
      // The orders column holds the bare number (the column header says what it counts).
      await expect(row.locator("td").nth(1)).toHaveText(String(before[`${period}Orders`] + 2))
    }
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      if (width !== 320) await info.attach(`dashboard-revenue-${width}.png`, {
        contentType: "image/png", body: await page.screenshot({ fullPage: true }),
      })
    }
  } finally {
    await payload.delete({ collection: "orders", id: order.id })
    if (dessertId) await payload.delete({ collection: "dessert-orders", id: dessertId })
  }
})

import { getTestPayload, uid } from "../test/integration"
import { expect, test } from "./fixtures"

const prepDate = (_input: undefined) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Toronto" }).format(new Date())
function shiftDate(day: string, offset: number) {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

test.skip(!process.env.TEST_DATABASE_URL, "requires a throwaway database")

type Status = "paid" | "ready" | "completed"

async function seed(payload: Awaited<ReturnType<typeof getTestPayload>>, date: string, status: Status, name: string) {
  const key = uid()
  return payload.create({
    collection: "dessert-orders",
    data: {
      number: "D-" + key, cartToken: key, status, reservedUntil: new Date().toISOString(),
      name, email: "find@example.com", phone: "+15145550100", locale: "en",
      lines: [{ dessertId: 1, variantId: "small", name: "Tart", flavour: "Pear", size: "S", quantity: 1, unitPrice: 1000 }],
      method: "pickup", date, window: { key: "am", label: "Morning", start: "09:00", end: "10:00" },
      deliveryFee: 0, taxGst: 0, taxQst: 0, total: 1000, stripePaymentIntentId: "pi_" + key,
    },
  })
}

test("dessert orders show on the prep page, stay off the home calendar, and a completed one offers a refund", async ({ page, baseURL }, info) => {
  test.setTimeout(150000)
  const payload = await getTestPayload()
  const today = prepDate(undefined)
  const created: number[] = []
  async function shot(name: string) {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await info.attach(`${name}-${width}.png`, { contentType: "image/png", body: await page.screenshot({ fullPage: true }) })
    }
    await page.setViewportSize({ width: 320, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  }
  try {
    await page.goto("/admin/login")
    await page.locator("#field-email").fill(process.env.E2E_STAFF_EMAIL!)
    await page.locator("#field-password").fill(process.env.E2E_STAFF_PASSWORD!)
    await page.locator("form button[type=submit]").click()
    await page.waitForURL(/\/admin\/?$/)
    await page.context().addCookies([{ name: "payload-lng", value: "en", url: baseURL! }])

    // W6-02: the old home page no longer lists dessert orders (desserts are out of the calendar
    // until they launch). The same checks now run on the dessert prep page, which still lists them.
    const soon = shiftDate(today, 1)
    const later = shiftDate(today, 5)
    const paid = await seed(payload, later, "paid", "Dash Paid")
    const ready = await seed(payload, soon, "ready", "Dash Ready")
    const done = await seed(payload, soon, "completed", "Dash Done")
    created.push(paid.id, ready.id, done.id)

    await page.goto("/admin")
    await expect(page.locator(`a[href="/admin/collections/dessert-orders/${ready.id}"]`)).toHaveCount(0)
    await page.goto("/admin/dessert-prep?date=" + soon)
    await expect(page.getByText(ready.number!).first()).toBeVisible()
    await expect(page.getByText("Dash Ready").first()).toBeVisible()
    await shot("prep-with-orders")
    await page.goto("/admin/collections/dessert-orders/" + ready.id)
    await page.waitForURL(new RegExp(`/dessert-orders/${ready.id}`))

    // Empty day with upcoming days.
    await page.goto("/admin/dessert-prep?date=" + shiftDate(today, 2))
    const upcoming = page.locator(".prep-upcoming")
    await expect(upcoming).toContainText("Next days with orders")
    await expect(upcoming.locator(`a[href="?date=${later}"]`)).toContainText("1 order")
    await expect(upcoming.locator(`a[href="?date=${soon}"]`)).toHaveCount(0)
    await expect(page.getByText("No orders for this day.")).toBeVisible()
    await shot("prep-empty-upcoming")
    await page.emulateMedia({ media: "print" })
    await expect(upcoming).toBeHidden()
    await page.emulateMedia({ media: "screen" })

    // Completed order: refund button, no cancel button.
    await page.goto("/admin/collections/dessert-orders/" + done.id)
    await expect(page.getByRole("button", { name: "Refund remaining balance" })).toBeVisible()
    await expect(page.getByRole("button", { name: /Cancel order/ })).toHaveCount(0)
    await shot("completed-refund")
  } finally {
    for (const id of created) await payload.delete({ collection: "dessert-orders", id })
  }
})

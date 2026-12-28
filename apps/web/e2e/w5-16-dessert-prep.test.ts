import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, mintLoginToken } from "../test/portal-fixtures"
import { expect, test } from "./fixtures"

const prep = "/admin/dessert-prep"
const api = "/api/dessert-orders"
test.skip(!process.env.TEST_DATABASE_URL, "requires a throwaway database")

const date = "2042-05-18"
const list = "/admin/collections/dessert-orders?where[and][0][date][equals]=" + date

async function seedOrder(payload: Awaited<ReturnType<typeof getTestPayload>>, day: string,
  status: "paid" | "ready" | "completed" = "paid") {
  const key = uid()
  const delivery = status === "paid"
  const french = status === "ready"
  const order = await payload.create({
    collection: "dessert-orders",
    data: {
      number: "D-" + key, cartToken: key, status, reservedUntil: new Date().toISOString(),
      name: delivery ? "Test A" : french ? "Test B" : "Test C", email: "prep@example.com",
      phone: delivery ? "+15145550100" : french ? "+15145550101" : "+15145550102", locale: french ? "fr" : "en",
      lines: [{ dessertId: 1, variantId: "small", name: french ? "Tarte" : "Tart",
        flavour: french ? "Poire" : "Pear", size: "S", quantity: 2, unitPrice: 425 }],
      method: delivery ? "delivery" : "pickup", date: day,
      window: status === "completed"
        ? { key: "pm", label: "Afternoon", start: "14:00", end: "16:00" }
        : { key: "am", label: french ? "Matin" : "Morning", start: "09:00", end: "10:00" },
      ...(delivery ? { address: "123 Example", postalCode: "H0H 0H0" } : {}),
      deliveryFee: delivery ? 250 : 0, taxGst: delivery ? 55 : 43, taxQst: delivery ? 110 : 85,
      total: delivery ? 1265 : 978,
    },
  })
  if (!order.number) throw new Error("Missing seeded order number")
  return { ...order, number: order.number }
}

test("visitor and signed-in customer cannot read prep or order data", async ({ page }) => {
  test.setTimeout(90000)
  const payload = await getTestPayload()
  const order = await seedOrder(payload, "2042-05-20")
  async function refused(who: "visitor" | "customer") {
    const path = prep + "?date=" + order.date
    const response = await page.request.get(path, { maxRedirects: 0 })
    const body = await response.text()
    expect(body).not.toContain(order.number)
    expect(body).not.toContain(order.phone)
    await page.goto(path)
    // A visitor is sent to the login page. A signed-in customer gets the admin's "Unauthorized" page.
    if (who === "visitor") await page.waitForURL(/\/admin\/login/)
    else await expect(page.locator('a[href="/admin/logout"]')).toBeVisible()
    await expect(page.locator(".dessert-prep")).toHaveCount(0)
    expect([401, 403]).toContain((await page.request.get(api)).status())
  }
  const customer = await makeNamedCustomer(payload, { locale: "en" })
  try {
    await refused("visitor")
    const token = await mintLoginToken(payload, customer.id)
    await page.goto("/en/auth/verify?token=" + token)
    await page.locator("[data-verify-submit]").click()
    await page.waitForURL(url => url.pathname.startsWith("/en/account"))
    await refused("customer")
  } finally {
    await payload.delete({ collection: "dessert-orders", id: order.id })
  }
})

test("daily prep and order detail on phones and desktop", async ({ page, baseURL }, info) => {
  test.setTimeout(150000)
  const payload = await getTestPayload()
  const order = await seedOrder(payload, date)
  const orders = [order]
  try {
    const pickup = await seedOrder(payload, date, "ready")
    orders.push(pickup)
    const done = await seedOrder(payload, date, "completed")
    orders.push(done)
    const other = await seedOrder(payload, "2042-05-21")
    orders.push(other)
    await page.goto("/admin/login")
    await page.locator("#field-email").fill(process.env.E2E_STAFF_EMAIL!)
    await page.locator("#field-password").fill(process.env.E2E_STAFF_PASSWORD!)
    await page.locator("form button[type=submit]").click()
    await page.waitForURL(/\/admin\/?$/)
    for (const lang of ["es", "en"]) {
      await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL! }])
      for (const [name, path, text] of [
        ["filled", prep + "?date=" + date, lang === "es" ? "Marcar como listo" : "Mark ready"],
        ["empty", prep + "?date=2042-05-19", lang === "es" ? "No hay pedidos" : "No orders"],
        ["list", list, order.number],
        ["order", "/admin/collections/dessert-orders/" + order.id, "$12.65"],
      ] as const) {
        await page.goto(path)
        await expect(page.getByText(text).first()).toBeVisible()
        if (name === "filled") {
          await expect(page.locator(".prep-summary li")).toHaveText(/4 ×/)
          await expect(page.locator(".dessert-prep section h2").nth(1)).toHaveText(/(Morning · Matin|Matin · Morning) · 09:00 – 10:00/)
          await expect(page.locator(".dessert-prep section h2").last()).toHaveText("Afternoon · 14:00 – 16:00")
          if (lang === "es") await expect(page.locator(".dessert-prep h1")).toContainText("domingo, 18 de mayo de 2042")
        }
        if (name === "list") {
          await expect(page.getByText(other.number)).toHaveCount(0)
          await expect(page.getByText(pickup.number)).toBeVisible()
          await expect(page.getByText(done.number)).toBeVisible()
        }
        for (const width of [320, 390, 1440]) {
          await page.setViewportSize({ width, height: 900 })
          await page.evaluate(() => document.fonts.ready.then(() => undefined))
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
          if (width !== 320) await info.attach([name, lang, width].join("-") + ".png", {
            contentType: "image/png", body: await page.screenshot({ fullPage: true }),
          })
        }
        if (name === "filled" && lang === "en") {
          await page.emulateMedia({ media: "print" })
          await expect(page.locator("nav:visible, .nav:visible, .app-header:visible, button:visible")).toHaveCount(0)
          await expect(page.getByText(order.number)).toBeVisible()
          await info.attach("prep-print.png", {
            contentType: "image/png", body: await page.screenshot({ fullPage: true }),
          })
          await page.emulateMedia({ media: "screen" })
        }
      }
    }
    await page.goto(list + "&where[and][1][method][equals]=pickup")
    await expect(page.getByText(pickup.number)).toBeVisible()
    await expect(page.getByText(done.number)).toBeVisible()
    await expect(page.getByText(order.number)).toHaveCount(0)
    await page.goto(list + "&where[and][1][status][equals]=ready")
    await expect(page.getByText(pickup.number)).toBeVisible()
    await expect(page.getByText(done.number)).toHaveCount(0)
    await expect(page.getByText(order.number)).toHaveCount(0)
    await page.setViewportSize({ width: 320, height: 800 })
    await page.goto(prep + "?date=" + date)
    const ready = page.getByRole("button", { name: "Mark ready" })
    await expect(ready).toBeVisible()
    const endpoint = api + "/" + order.id
    expect((await page.request.patch(endpoint, { data: { status: "ready" } })).ok()).toBe(true)
    await ready.click()
    await expect(page.locator(".dessert-prep").getByRole("alert")).toContainText("Change unconfirmed")
    await page.getByRole("button", { name: "Reload" }).click()
    const card = page.locator(".dessert-prep article").filter({ hasText: order.number })
    // Handing an order over asks for confirmation with the order number.
    await card.getByRole("button", { name: "Mark handed over" }).click()
    const dialog = page.getByRole("dialog", { name: new RegExp(order.number) })
    await expect(dialog).toBeVisible()
    await dialog.getByRole("button", { name: "Not yet" }).click()
    await expect(dialog).toBeHidden()
    await expect(card).not.toContainText("Completed")
    await card.getByRole("button", { name: "Mark handed over" }).click()
    await dialog.getByRole("button", { name: "Mark handed over" }).click()
    await expect(card).toContainText("Completed")
  } finally {
    for (const seeded of orders) await payload.delete({ collection: "dessert-orders", id: seeded.id })
  }
})

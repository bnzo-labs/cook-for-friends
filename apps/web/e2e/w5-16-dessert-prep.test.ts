import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, mintLoginToken } from "../test/portal-fixtures"
import { expect, test } from "./fixtures"

const prep = "/admin/dessert-prep"
const api = "/api/dessert-orders"
test.skip(!process.env.TEST_DATABASE_URL, "requires a throwaway database")

test("visitor and signed-in customer cannot read prep or order data", async ({ page }) => {
  test.setTimeout(90000)
  async function refused() {
    const response = await page.goto(prep)
    expect(page.url().includes("/admin/login") || [403, 404].includes(response!.status())).toBe(true)
    await expect(page.locator(".dessert-prep")).toHaveCount(0)
    expect([401, 403]).toContain((await page.request.get(api)).status())
  }
  await refused()
  const payload = await getTestPayload()
  const customer = await makeNamedCustomer(payload, { locale: "en" })
  try {
    const token = await mintLoginToken(payload, customer.id)
    await page.goto("/en/auth/verify?token=" + token)
    await page.locator("[data-verify-submit]").click()
    await page.waitForURL(url => url.pathname.startsWith("/en/account"))
    await refused()
  } finally {
    await payload.delete({ collection: "customers", id: customer.id })
  }
})

test("daily prep and order detail on phones and desktop", async ({ page, baseURL }, info) => {
  test.setTimeout(150000)
  const payload = await getTestPayload()
  const key = uid()
  const date = "2042-05-18"
  const order = await payload.create({
    collection: "dessert-orders",
    data: {
      number: "D-" + key, cartToken: key, status: "paid", reservedUntil: new Date().toISOString(),
      name: "Test", email: "prep@example.com", phone: "+15145550100", locale: "en",
      lines: [{ dessertId: 1, variantId: "small", name: "Tart", flavour: "Pear", size: "S", quantity: 2, unitPrice: 425 }],
      method: "delivery", date, window: { key: "am", label: "AM", start: "09:00", end: "10:00" },
      address: "123 Example", postalCode: "H0H 0H0", deliveryFee: 250, taxGst: 55, taxQst: 110, total: 1265,
    },
  })
  try {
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
        ["order", "/admin/collections/dessert-orders/" + order.id, "12.65"],
      ] as const) {
        await page.goto(path)
        await expect(page.getByText(text).first()).toBeVisible()
        for (const width of [320, 390, 1440]) {
          await page.setViewportSize({ width, height: 900 })
          await page.evaluate(() => document.fonts.ready.then(() => undefined))
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
          if (width !== 320) await info.attach([name, lang, width].join("-") + ".png", {
            contentType: "image/png", body: await page.screenshot({ fullPage: true }),
          })
        }
      }
    }
    await page.setViewportSize({ width: 320, height: 800 })
    await page.goto(prep + "?date=" + date)
    const ready = page.getByRole("button", { name: "Mark ready" })
    await expect(ready).toBeVisible()
    const endpoint = api + "/" + order.id
    expect((await page.request.patch(endpoint, { data: { status: "ready" } })).ok()).toBe(true)
    await ready.click()
    await expect(page.getByText(/Change unconfirmed/)).toBeVisible()
    await page.reload()
    await page.getByRole("button", { name: "Mark handed over" }).click()
    await expect(page.locator(".dessert-prep article")).toContainText("Completed")
  } finally {
    await payload.delete({ collection: "dessert-orders", id: order.id })
  }
})

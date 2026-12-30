import { makeCourse, makeSession } from "../test/fixtures"
import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, makePaidOrder } from "../test/portal-fixtures"
import { expect, test } from "./fixtures"

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD, TEST_DATABASE_URL } = process.env
test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD || !TEST_DATABASE_URL, "Needs test database and staff credentials")

for (const lang of ["es", "en"] as const) {
  test(`admin search in ${lang}`, async ({ page, baseURL }) => {
    test.setTimeout(90000)
    const payload = await getTestPayload()
    const key = uid()
    const cleanup: (() => Promise<unknown>)[] = []
    const track = <T extends { id: number }>(collection: "customers" | "sessions" | "orders" | "courses", doc: T) => {
      cleanup.unshift(() => payload.delete({ collection, id: doc.id }))
      return doc
    }
    try {
      const customer = track("customers", await makeNamedCustomer(payload, { firstName: "Tést", lastName: `Côté ${key}` }))
      const digits = String(customer.id).padStart(7, "0")
      await payload.update({
        collection: "customers",
        id: customer.id,
        data: { phone: `514 ${digits.slice(0, 3)} ${digits.slice(3)}` },
      })
      const course = track("courses", await makeCourse(payload, "in_person"))
      const titles = { fr: `Pomme ${key}`, en: `Apple ${key}` }
      for (const locale of ["fr", "en"] as const) {
        await payload.update({ collection: "courses", id: course.id, locale, data: { title: titles[locale], slug: `test-${locale}-${key}` } })
      }
      const session = track("sessions", await makeSession(payload, course.id))
      const order = track("orders", await makePaidOrder(payload, customer.id, course, { sessionId: session.id }))

      await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL! }])
      const box = page.locator(".cff-top [role=combobox]")
      const post = (query: string, origin = new URL(baseURL!).origin) =>
        page.request.post("/api/admin-search", { headers: { Origin: origin }, data: { query } })
      expect([401, 403]).toContain((await post(key)).status())
      await page.goto("/admin/login")
      await expect(box).toHaveCount(0)
      await page.locator("#field-email").fill(E2E_STAFF_EMAIL!)
      await page.locator("#field-password").fill(E2E_STAFF_PASSWORD!)
      await page.locator("form button[type=submit]").click()
      await page.waitForURL(/\/admin\/?$/, { timeout: 30000 })
      await expect(box).toBeVisible()
      expect((await post(key, "https://example.invalid")).status()).toBe(403)
      for (const invalid of ["a", "x".repeat(101)]) expect((await post(invalid)).status()).toBe(400)
      const choice = page.locator("#cff-results [aria-selected=true]")
      await box.fill(key)
      await expect(page.locator("#cff-results [role=group]")).toHaveCount(4)
      for (const width of [390, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 960 })
        await expect(choice).toBeVisible()
        expect(await page.locator(".cff-top").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
        if (width === 390 || width === 1440) await page.screenshot({ path: `test-results/w6-04a/${lang}-${width}.png` })
      }
      await box.press("Escape")
      await expect(box).toHaveValue("")
      await box.press("Escape")
      await expect(box).toHaveAttribute("aria-expanded", "false")
      await page.keyboard.press("/")
      await expect(box).toBeFocused()
      await page.keyboard.type(`test cote ${key}`)
      await expect(choice).toContainText("Côté")
      await box.press("ArrowDown")
      await expect(choice).toContainText(order.number)
      await box.press("ArrowUp")
      await box.press("Enter")
      await expect(page).toHaveURL(new RegExp(`customers[?]customer=${customer.id}`))
      await expect(page.locator(".cff-panel")).toContainText("Côté")
      await expect(box).toHaveValue("")
      await page.goBack()
      await expect(page).toHaveURL(/\/admin\/?$/)
      await page.keyboard.press("Control+k")
      await expect(box).toBeFocused()
      await box.fill("514" + digits)
      await expect(choice).toContainText("Côté")
      await box.fill(order.number.slice(4))
      await expect(choice).toContainText(order.number)
      await choice.click()
      await expect(page).toHaveURL(new RegExp(`orders[?]order=${order.id}`))
      await expect(page.locator(".cff-panel")).toContainText(order.number)
      await box.fill(lang === "en" ? titles.fr : titles.en)
      await expect(choice).toHaveAttribute("href", `/admin/collections/sessions?class=${session.id}`)
      await expect(choice).toContainText(lang === "en" ? titles.en : titles.fr)
      await choice.click()
      await expect(page).toHaveURL(new RegExp(`sessions[?]class=${session.id}`))
      await expect(page.locator(".cff-panel")).toBeVisible()
      await box.fill(uid())
      await expect(page.locator(".cff-search p")).toHaveText(lang === "en" ? "No matches." : "Sin coincidencias.")
      if (lang === "en") {
        await page.goto(`/admin/collections/courses/${course.id}`)
        const title = page.locator("#field-title")
        await title.fill(`Unsaved ${key}`)
        await box.fill(order.number)
        await expect(choice).toContainText(order.number)
        await box.press("Enter")
        const stay = page.locator("#confirm-cancel:visible")
        await expect(stay).toBeVisible()
        await stay.click()
        await expect(stay).toBeHidden()
        await expect(title).toHaveValue(`Unsaved ${key}`)
        await box.fill(key)
        await expect(choice).toContainText("Côté")
      }
      await page.route("**/api/admin-search", (route) => route.fulfill({ status: 500 }))
      // A new text: filling in what the box already holds sends no request.
      await box.fill(uid())
      await expect(page.locator(".cff-search p")).toContainText(lang === "en" ? "Search failed" : "No se pudo buscar")
    } finally {
      for (const remove of cleanup) await remove()
    }
  })
}

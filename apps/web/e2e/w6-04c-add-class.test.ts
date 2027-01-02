import { makeCourse, makeSession } from "../test/fixtures"
import { getTestPayload, uid } from "../test/integration"
import { expect, test as base } from "./fixtures"

const test = base.extend<{ staff: { email: string; password: string } }>({
  staff: async ({}, use) => {
    const payload = await getTestPayload()
    const email = `staff-${uid()}@example.com`
    const password = uid() + uid()
    const user = await payload.create({ collection: "users", data: { email, password, role: "staff" } })
    try {
      await use({ email, password })
    } finally {
      await payload.delete({ collection: "users", id: user.id })
    }
  },
})
test.skip(!process.env.TEST_DATABASE_URL, "Requires a test database")
test.use({ timezoneId: "Asia/Tokyo" })

for (const lang of ["en", "es"]) {
  test("add class in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "draft")
    const year = new Date().getUTCFullYear() + 1
    const month = lang === "en" ? "01" : "07"
    const date = year + "-" + month + "-15"
    try {
      const previous = await makeSession(payload, course.id, 9)
      await payload.update({
        collection: "sessions", id: previous.id,
        data: { location: { city: "Montréal" }, startsAt: date + "T15:00Z", endsAt: date + "T17:00Z" },
      })
      await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL! }])
      await page.goto("/admin/login")
      await page.locator("#field-email").fill(staff.email)
      await page.locator("#field-password").fill(staff.password)
      await page.locator("form button[type=submit]").click()
      await page.waitForURL(/\/admin\/?$/)
      const form = page.locator(".cff-create")
      const add = page.locator(".cff-add")
      const submit = form.locator("button[type=submit]")
      // "Add class" is the main button of Home and Classes only (W6-11b).
      for (const path of ["/admin/collections/waitlist-entries", "/admin/collections/orders", "/admin/collections/customers", "/admin/revenue"]) {
        await page.goto(path)
        await expect(page.locator(".cff-top"), path + ": page").toBeVisible()
        await expect(add, path + ": no Add class").toHaveCount(0)
      }
      await page.goto("/admin/collections/sessions")
      await add.press("Enter")
      await expect(form).toBeVisible()
      expect(new URL(page.url()).pathname).toBe("/admin/collections/sessions")
      await page.goBack()
      await expect(form).toHaveCount(0)
      await page.goto("/admin")
      await add.press("Enter")
      await expect(form).toBeVisible()
      expect(new URL(page.url()).pathname).toBe("/admin")
      await expect(add).toHaveAttribute("aria-current", "true")
      await expect(form).not.toContainText(/goes on sale|sale a la venta/)
      await page.setViewportSize({ width: 1440, height: 900 })
      await submit.press("Enter")
      await expect(page.locator("#add-course")).toBeFocused()
      await expect(form.locator("[aria-invalid=true]")).toHaveCount(5)
      await page.screenshot({ path: "test-results/w6-04c/" + lang + "-errors.png" })
      await page.selectOption("#add-course", String(course.id))
      await expect(page.locator("#add-capacity")).toHaveValue("9")
      await expect(form).toContainText("$50.00")
      await expect(form).toContainText(/published|publique/)
      // The panel has two summaries now: this one is the location, found by its text.
      const location = form.locator("summary", { hasText: /^(Location|Lugar)/ })
      await expect(location).toContainText("Montréal")
      await location.press("Enter")
      await page.fill("#add-city", "Québec")
      await location.press("Enter")
      await page.fill("#add-date", date)
      await expect(form).toContainText(/Already that day:|Ese día también:/)
      await page.fill("#add-start", "18:30")
      await page.fill("#add-end", "20:00")
      await page.fill("#add-capacity", "0")
      await submit.press("Enter")
      await expect(page.locator("#add-capacity")).toBeFocused()
      await expect(page.locator("#add-start")).toHaveValue(/^6:30\s?p/i)
      await page.fill("#add-capacity", "7")
      for (const width of [390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await expect(submit).toBeVisible()
        expect(await form.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
        if (width === 390 || width === 1440) {
          await page.screenshot({ path: "test-results/w6-04c/" + lang + "-" + width + ".png" })
        }
      }
      await page.route("**/admin?add=1", route => route.abort("failed"), { times: 1 })
      await submit.click()
      await expect(form.getByRole("alert")).toContainText(/Couldn’t save|No se pudo guardar/)
      await submit.scrollIntoViewIfNeeded()
      const box = await submit.boundingBox()
      if (!box) throw new Error("Missing submit button")
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)
      await page.waitForURL(/class=\d+/)
      const id = Number(new URL(page.url()).searchParams.get("class"))
      await expect(page.locator('[data-class-id="' + id + '"][aria-current=true]')).toBeVisible()
      await expect(page.locator(".cff-panel")).toBeVisible()
      const sessions = await payload.find({ collection: "sessions", where: { course: { equals: course.id } } })
      expect(sessions.totalDocs).toBe(2)
      expect(sessions.docs.find(s => s.id === id)).toMatchObject({
        startsAt: date + (month === "01" ? "T23:30:00.000Z" : "T22:30:00.000Z"), location: { city: "Québec" },
      })
      await page.goBack()
      // Back on the page the panel was opened from (Home), with no panel in the address.
      await expect
        .poll(() => {
          const u = new URL(page.url())
          return u.pathname + (u.searchParams.has("add") || u.searchParams.has("class") ? "?panel" : "")
        })
        .toBe("/admin")
    } finally {
      await payload.delete({ collection: "sessions", where: { course: { equals: course.id } } })
      await payload.delete({ collection: "courses", id: course.id })
    }
  })
}

import { makeCourse } from "../test/fixtures"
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
  test("pickers, more options and leaving in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "published")
    const year = new Date().getUTCFullYear() + 1
    const month = lang === "en" ? "01" : "07"
    const date = year + "-" + month + "-15"
    try {
      await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL! }])
      await page.goto("/admin/login")
      await page.locator("#field-email").fill(staff.email)
      await page.locator("#field-password").fill(staff.password)
      await page.locator("form button[type=submit]").click()
      await page.waitForURL(/\/admin\/?$/)
      const form = page.locator(".cff-create")
      await page.locator(".cff-add").press("Enter")
      await expect(form).toBeVisible()
      // Nothing typed: Close just closes.
      await page.locator(".cff-panel__close").click()
      await expect(form).toHaveCount(0)
      await page.locator(".cff-add").press("Enter")

      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 })
        // Calendar: past days are disabled, Escape closes the list and not the panel.
        await page.locator("#add-date").click()
        const popper = page.locator(".react-datepicker-popper")
        await expect(popper).toBeVisible()
        await expect(popper.locator(".react-datepicker__day--disabled").first()).toBeVisible()
        const box = await popper.boundingBox()
        expect(box && box.x >= 0 && box.x + box.width <= width).toBe(true)
        await page.keyboard.press("Escape")
        await expect(popper).toHaveCount(0)
        await expect(form).toBeVisible()
        // Times: every 30 minutes, and the end list starts after the start.
        await page.locator("#add-start").click()
        await expect(page.locator(".react-datepicker__time-list-item").nth(1)).toBeVisible()
        await page.keyboard.press("Escape")
        await expect(form).toBeVisible()
      }

      await page.fill("#add-date", date)
      await page.locator("#add-start").click()
      await page.locator(".react-datepicker__time-list-item", { hasText: /6:30|18:30/ }).first().click()
      await page.locator("#add-end").click()
      const first = await page.locator(".react-datepicker__time-list-item:not(.react-datepicker__time-list-item--disabled)").first().textContent()
      expect(first).toMatch(/7:00|19:00/)
      await page.keyboard.press("Escape")
      await page.fill("#add-end", "20:15")
      await page.keyboard.press("Tab")
      await page.fill("#add-capacity", "8")

      // More options and Location stay in the panel and keep what was typed.
      await expect(form.locator("a[href*='collections/sessions/create']")).toHaveCount(0)
      await form.locator("summary").last().click()
      await page.selectOption("#add-level", "advanced")
      await page.fill("#add-notes", "Bring an apron")
      await form.locator("summary").last().click()
      await form.locator("summary").first().click()
      await page.fill("#add-city", "Québec")
      await form.locator("summary").first().click()
      await expect(page.locator("#add-notes")).toHaveValue("Bring an apron")

      // Choosing a course fills times and keeps level and notes.
      await page.selectOption("#add-course", String(course.id))
      await expect(page.locator("#add-level")).toHaveValue("advanced")
      await expect(page.locator("#add-notes")).toHaveValue("Bring an apron")

      // Leaving with something typed asks first, with Keep editing as the main button.
      await page.locator(".cff-panel__close").click()
      const dialog = page.locator("dialog.cff-keep")
      await expect(dialog).toBeVisible()
      await expect(dialog.locator(".cff-keep__main")).toBeFocused()
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
      await expect(page.locator("#add-notes")).toHaveValue("Bring an apron")

      await page.fill("#add-start", "18:30")
      await page.fill("#add-end", "20:15")
      await page.fill("#add-capacity", "8")
      await form.locator("button[type=submit]").click()
      await page.waitForURL(/class=\d+/)
      const id = Number(new URL(page.url()).searchParams.get("class"))
      const saved = await payload.findByID({ collection: "sessions", id })
      expect(saved.startsAt).toBe(date + (month === "01" ? "T23:30:00.000Z" : "T22:30:00.000Z"))
      expect(saved.level).toBe("advanced")
      expect(saved.notes).toBe("Bring an apron")
    } finally {
      await payload.delete({ collection: "sessions", where: { course: { equals: course.id } } })
      await payload.delete({ collection: "courses", id: course.id })
    }
  })
}

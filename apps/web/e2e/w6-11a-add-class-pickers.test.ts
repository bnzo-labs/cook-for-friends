import type { Page } from "@playwright/test"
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

/** The list writes times as the admin does ("6:30 p.m."). The expected text is built the same way. */
const clock = (lang: string, h: number, m: number) =>
  new Intl.DateTimeFormat(lang === "en" ? "en-CA" : "es-419", { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(new Date(Date.UTC(2000, 0, 1, h, m)))
const exact = (text: string) => new RegExp("^" + text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s/g, "\\s") + "$")

async function signIn(page: Page, baseURL: string, lang: string, staff: { email: string; password: string }) {
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
  await page.goto("/admin/login")
  await page.locator("#field-email").fill(staff.email)
  await page.locator("#field-password").fill(staff.password)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)
}

for (const lang of ["en", "es"]) {
  test("pickers, more options and saved times in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "published")
    const year = new Date().getUTCFullYear() + 1
    const january = lang === "en"
    const date = year + (january ? "-01-15" : "-07-15")
    try {
      await signIn(page, baseURL!, lang, staff)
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
        // Times: a list every 30 minutes, at least five rows, and Escape after arrow keys closes it and keeps the focus.
        const start = page.locator("#add-start")
        await start.click()
        await expect(start).toHaveAttribute("aria-expanded", "true")
        expect(await page.getByRole("option").count()).toBe(48)
        const list = await page.getByRole("listbox").boundingBox()
        expect(list && list.height >= 5 * 30 && list.x >= 0 && list.x + list.width <= width).toBe(true)
        await page.keyboard.press("ArrowDown")
        await page.keyboard.press("ArrowDown")
        await expect(start).toHaveAttribute("aria-activedescendant", /.+/)
        await page.keyboard.press("Escape")
        await expect(start).toHaveAttribute("aria-expanded", "false")
        await expect(start).toBeFocused()
        await expect(form).toBeVisible()
      }

      // Date by typing, start from the list by its exact text, end typed in another format.
      await page.fill("#add-date", date)
      await page.locator("#add-start").click()
      await page.getByRole("option", { name: exact(clock(lang, 18, 30)) }).click()
      await expect(page.locator("#add-start")).toHaveValue(exact(clock(lang, 18, 30)))
      await page.locator("#add-end").click()
      // The end list only holds later times, and the first one is 7:00 p.m.
      await expect(page.getByRole("option").first()).toHaveText(exact(clock(lang, 19, 0)))
      expect(await page.getByRole("option", { name: exact(clock(lang, 18, 30)) }).count()).toBe(0)
      await page.keyboard.press("Escape")
      await page.fill("#add-end", lang === "en" ? "8:15 p.m." : "8:15 p. m.")
      await page.keyboard.press("Tab")
      await expect(page.locator("#add-end")).toHaveValue(exact(clock(lang, 20, 15)))
      await page.fill("#add-capacity", "8")
      // Once chosen, the date shows its weekday.
      await page.locator("#add-date").blur()
      await expect(page.locator("#add-date")).toHaveValue(/\b2\d{3}\b/)
      await expect(page.locator("#add-date")).not.toHaveValue(date)

      // More options and Location stay in the panel and keep what was typed.
      const more = form.locator("summary", { hasText: /^(More options|Más opciones)/ })
      const place = form.locator("summary", { hasText: /^(Location|Lugar)/ })
      await expect(form.locator("a[href*='collections/sessions/create']")).toHaveCount(0)
      await more.click()
      await page.selectOption("#add-level", "advanced")
      await page.fill("#add-notes", "Bring an apron")
      await more.click()
      await place.click()
      await page.fill("#add-city", "Québec")
      await place.click()
      await expect(page.locator("#add-notes")).toHaveValue("Bring an apron")

      // Choosing a course keeps level and notes, and waits until the last class's values have loaded.
      await page.selectOption("#add-course", String(course.id))
      await expect(form.getByText(/\$\d/)).toBeVisible()
      await expect(form.getByText(/Loading…|Cargando…/)).toHaveCount(0)
      await expect(page.locator("#add-level")).toHaveValue("advanced")
      await expect(page.locator("#add-notes")).toHaveValue("Bring an apron")
      await page.locator("#add-start").fill("6:30 pm")
      await page.locator("#add-end").fill("20:15")
      await page.fill("#add-capacity", "8")

      await form.locator("button[type=submit]").click()
      await page.waitForURL(/class=\d+/)
      const id = Number(new URL(page.url()).searchParams.get("class"))
      const saved = await payload.findByID({ collection: "sessions", id })
      const next = (t: string) => new Date(Date.parse(date + "T" + t + "Z") + 86400000).toISOString()
      expect(saved.startsAt).toBe(date + (january ? "T23:30:00.000Z" : "T22:30:00.000Z"))
      expect(saved.endsAt).toBe(next(january ? "01:15:00.000" : "00:15:00.000"))
      expect(saved.level).toBe("advanced")
      expect(saved.notes).toBe("Bring an apron")
    } finally {
      await payload.delete({ collection: "sessions", where: { course: { equals: course.id } } })
      await payload.delete({ collection: "courses", id: course.id })
    }
  })

  test("a time that is not valid stays typed and is not saved in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "published")
    const date = new Date().getUTCFullYear() + 1 + "-01-15"
    try {
      await signIn(page, baseURL!, lang, staff)
      const form = page.locator(".cff-create")
      await page.locator(".cff-add").press("Enter")
      await page.selectOption("#add-course", String(course.id))
      await expect(form.getByText(/Loading…|Cargando…/)).toHaveCount(0)
      await page.fill("#add-date", date)
      await page.fill("#add-start", "6:15 pm")
      await page.keyboard.press("Tab")
      await page.fill("#add-start", "7:4")
      await page.keyboard.press("Tab")
      // What was typed stays, with the field's error under it. It is not swapped for 6:15 p.m.
      await expect(page.locator("#add-start")).toHaveValue("7:4")
      await expect(page.locator("#add-start")).toHaveAttribute("aria-invalid", "true")
      await expect(page.locator("#err-start")).toBeVisible()
      await page.fill("#add-end", "20:15")
      await page.fill("#add-capacity", "8")
      await form.locator("button[type=submit]").click()
      await expect(page.locator("#add-start")).toBeFocused()
      await expect(page.locator("#add-start")).toHaveValue("7:4")
      expect(new URL(page.url()).searchParams.get("class")).toBeNull()
      expect((await payload.find({ collection: "sessions", where: { course: { equals: course.id } } })).totalDocs).toBe(0)
      // A bad date is the same.
      await page.fill("#add-date", "2027-02-30")
      await page.keyboard.press("Tab")
      await expect(page.locator("#add-date")).toHaveValue("2027-02-30")
      await expect(page.locator("#add-date")).toHaveAttribute("aria-invalid", "true")
      // Fixing the time makes it saveable.
      await page.fill("#add-date", date)
      await page.fill("#add-start", "1830")
      await form.locator("button[type=submit]").click()
      await page.waitForURL(/class=\d+/)
      expect((await payload.find({ collection: "sessions", where: { course: { equals: course.id } } })).totalDocs).toBe(1)
    } finally {
      await payload.delete({ collection: "sessions", where: { course: { equals: course.id } } })
      await payload.delete({ collection: "courses", id: course.id })
    }
  })

  test("every way out asks first, and a failed save keeps everything in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "published")
    const other = await makeSession(payload, course.id, 6)
    try {
      await payload.update({ collection: "sessions", id: other.id, data: { startsAt: new Date(Date.now() + 3600_000).toISOString(), endsAt: new Date(Date.now() + 7200_000).toISOString() } })
      await signIn(page, baseURL!, lang, staff)
      const form = page.locator(".cff-create")
      const dialog = page.locator("dialog.cff-keep")
      const open = async () => {
        await page.goto("/admin")
        await page.locator(".cff-add").press("Enter")
        await expect(form).toBeVisible()
        await page.locator("#add-city").evaluate(el => { (el.closest("details") as HTMLDetailsElement).open = true })
        await page.fill("#add-city", "Québec")
      }
      const wayOut: Record<string, () => Promise<unknown>> = {
        "another class": () => page.locator("a[data-class-id]").first().click(),
        "the menu": () => page.locator("nav a[href^='/admin/collections/']").first().click(),
        "the panel's close": () => page.locator(".cff-panel__close").click(),
        "Back": () => page.goBack(),
      }
      for (const [name, go] of Object.entries(wayOut)) {
        // Keep editing: stay, with everything typed.
        await open()
        const before = page.url()
        await go()
        await expect(dialog, name).toBeVisible()
        await expect(dialog.locator(".cff-keep__main")).toBeFocused()
        await dialog.locator(".cff-keep__main").click()
        await expect(form).toBeVisible()
        await expect(page.locator("#add-city")).toHaveValue("Québec")
        expect(page.url(), name).toBe(before)
        // Discard: go where the person wanted to go.
        await go()
        await expect(dialog, name).toBeVisible()
        await dialog.getByRole("button", { name: /Discard|Descartar/ }).click()
        await expect(form, name).toHaveCount(0)
        expect(page.url(), name).not.toBe(before)
      }

      // A click that opens another tab doesn't ask.
      await open()
      const [tab] = await Promise.all([page.context().waitForEvent("page"), page.locator("a[data-class-id]").first().click({ modifiers: ["Control"] })])
      await tab.close()
      await expect(dialog).toBeHidden()
      await expect(form).toBeVisible()

      // A failed save keeps everything typed.
      await page.selectOption("#add-course", String(course.id))
      await expect(form.getByText(/Loading…|Cargando…/)).toHaveCount(0)
      await page.fill("#add-date", new Date().getUTCFullYear() + 1 + "-01-15")
      await page.fill("#add-start", "6:30 p.m.")
      await page.fill("#add-end", "8:15 p.m.")
      await page.fill("#add-capacity", "8")
      await page.route("**/admin?add=1", route => route.abort("failed"), { times: 1 })
      await form.locator("button[type=submit]").click()
      await expect(form.getByRole("alert")).toBeVisible()
      await expect(page.locator("#add-city")).toHaveValue("Québec")
      await expect(page.locator("#add-capacity")).toHaveValue("8")
      await expect(page.locator("#add-start")).toHaveValue(exact(clock(lang, 18, 30)))
      await expect(page.locator("#add-end")).toHaveValue(exact(clock(lang, 20, 15)))
      // After a save that worked, leaving doesn't ask.
      await form.locator("button[type=submit]").click()
      await page.waitForURL(/class=\d+/)
      await page.goBack()
      await expect(dialog).toHaveCount(0)
    } finally {
      await payload.delete({ collection: "sessions", where: { course: { equals: course.id } } })
      await payload.delete({ collection: "courses", id: course.id })
    }
  })
}

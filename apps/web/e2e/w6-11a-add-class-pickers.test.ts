import type { Locator, Page } from "@playwright/test"
import type { Lang } from "../src/admin/frame/strings"
import { weekdayDate } from "../src/admin/home/format"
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
const LOADING = /Loading…|Cargando…/
const year = () => new Date().getUTCFullYear() + 1

async function signIn(page: Page, baseURL: string, lang: string, staff: { email: string; password: string }) {
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
  await page.goto("/admin/login")
  await page.locator("#field-email").fill(staff.email)
  await page.locator("#field-password").fill(staff.password)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)
}

/** The times in the list only: the page also holds native selects with their own options. */
const timeOptions = (page: Page) => page.getByRole("listbox").getByRole("option")
const openDetails = (page: Page, field: string) => page.locator(field).evaluate(el => { (el.closest("details") as HTMLDetailsElement).open = true })

/** Picks the course, waits for its values, and types everything the class needs. The start comes from the list. */
async function fillAll(page: Page, lang: string, courseId: number, date: string) {
  await page.selectOption("#add-course", String(courseId))
  await expect(page.locator(".cff-create").getByText(LOADING)).toHaveCount(0)
  await page.fill("#add-date", date)
  await page.locator("#add-start").click()
  await timeOptions(page).filter({ hasText: exact(clock(lang, 18, 30)) }).click()
  await page.locator("#add-end").fill("20:15")
  await page.keyboard.press("Tab")
  await page.fill("#add-capacity", "8")
  await openDetails(page, "#add-level")
  await page.selectOption("#add-level", "advanced")
  await page.fill("#add-notes", "Bring an apron")
  await openDetails(page, "#add-city")
  await page.fill("#add-city", "Québec")
}

async function expectFilled(page: Page, lang: string, courseId: number, date: string) {
  await expect(page.locator("#add-course")).toHaveValue(String(courseId))
  await expect(page.locator("#add-date")).toHaveValue(longDay(lang, date))
  await expect(page.locator("#add-start")).toHaveValue(exact(clock(lang, 18, 30)))
  await expect(page.locator("#add-end")).toHaveValue(exact(clock(lang, 20, 15)))
  await expect(page.locator("#add-capacity")).toHaveValue("8")
  await expect(page.locator("#add-level")).toHaveValue("advanced")
  await expect(page.locator("#add-notes")).toHaveValue("Bring an apron")
  await expect(page.locator("#add-city")).toHaveValue("Québec")
}

/** The form has read storage (or found none) once it says so: only then are empty fields meaningful. */
const draftKeys = (page: Page) => page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith("cff-add-class-draft:")))
/** The whole localized date the field shows, weekday and year included. */
const longDay = (lang: string, day: string) => weekdayDate(day, lang as Lang, new Date("1900-01-01T12:00Z"))

async function expectEmpty(page: Page) {
  await expect(page.locator(".cff-create[data-ready]")).toBeVisible()
  for (const field of ["#add-course", "#add-date", "#add-start", "#add-end", "#add-capacity", "#add-level", "#add-notes", "#add-city"]) {
    await expect(page.locator(field), field).toHaveValue("")
  }
}

/** Refuses the next save: the server action is the one POST that carries a `next-action` header. Resolves once it was refused. */
async function failNextSave(page: Page) {
  let refused!: () => void
  const done = new Promise<void>(resolve => { refused = resolve })
  let used = false
  await page.route("**/*", route => {
    const req = route.request()
    if (used || req.method() !== "POST" || !("next-action" in req.headers())) return route.fallback()
    used = true
    refused()
    return route.abort("failed")
  })
  return done
}

const restoredLine = (page: Page) => page.locator(".cff-restored")
const startOver = (lang: string) => new RegExp(lang === "en" ? "^Start over$" : "^Empezar de nuevo$")
const keptText = (lang: string) => (lang === "en" ? "We kept what you typed." : "Guardamos lo que escribiste.")

async function cleanUp(course: { id: number }) {
  const payload = await getTestPayload()
  await payload.delete({ collection: "sessions", where: { course: { equals: course.id } } })
  await payload.delete({ collection: "courses", id: course.id })
}

for (const lang of ["en", "es"]) {
  test("pickers, more options and saved times in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "published")
    const january = lang === "en"
    const date = year() + (january ? "-01-15" : "-07-15")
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
        await expect(timeOptions(page)).toHaveCount(48)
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

      // The end list only holds times after the start, and the first one is 7:00 p.m.
      await page.fill("#add-date", date)
      await page.locator("#add-start").click()
      await timeOptions(page).filter({ hasText: exact(clock(lang, 18, 30)) }).click()
      await expect(page.locator("#add-start")).toHaveValue(exact(clock(lang, 18, 30)))
      await page.locator("#add-end").click()
      await expect(timeOptions(page).first()).toHaveText(exact(clock(lang, 19, 0)))
      await expect(timeOptions(page).filter({ hasText: exact(clock(lang, 18, 30)) })).toHaveCount(0)
      await page.keyboard.press("Escape")
      await page.fill("#add-end", lang === "en" ? "8:15 p.m." : "8:15 p. m.")
      await page.keyboard.press("Tab")
      await expect(page.locator("#add-end")).toHaveValue(exact(clock(lang, 20, 15)))
      // Once chosen, the date shows its weekday.
      await page.locator("#add-date").blur()
      await expect(page.locator("#add-date")).toHaveValue(longDay(lang, date))
      await expect(page.locator("#err-date")).toHaveCount(0)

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

      // Choosing a course keeps level and notes, and resets the times to the last class's.
      await page.selectOption("#add-course", String(course.id))
      await expect(form.getByText(/\$\d/)).toBeVisible()
      await expect(form.getByText(LOADING)).toHaveCount(0)
      await expect(page.locator("#add-level")).toHaveValue("advanced")
      await expect(page.locator("#add-notes")).toHaveValue("Bring an apron")
      // Now, with the course loaded, the PM time is chosen from the list, and that choice is what is saved.
      await page.locator("#add-start").click()
      await timeOptions(page).filter({ hasText: exact(clock(lang, 18, 30)) }).click()
      await expect(page.locator("#add-start")).toHaveValue(exact(clock(lang, 18, 30)))
      await page.locator("#add-end").click()
      await timeOptions(page).filter({ hasText: exact(clock(lang, 20, 0)) }).click()
      await expect(page.locator("#add-end")).toHaveValue(exact(clock(lang, 20, 0)))
      await page.fill("#add-capacity", "8")

      await form.locator("button[type=submit]").click()
      await page.waitForURL(/class=\d+/)
      const id = Number(new URL(page.url()).searchParams.get("class"))
      // Notes are saved in the content language: en for the English admin, fr for the Spanish one.
      const saved = await payload.findByID({ collection: "sessions", id, locale: lang === "en" ? "en" : "fr" })
      // 18:30 to 20:00 in Montréal, whatever the browser's zone: UTC-5 in January, UTC-4 in July.
      const shift = january ? 5 : 4
      const utc = (hour: number, minute: number) => new Date(Date.parse(date + "T00:00:00.000Z") + ((hour + shift) * 60 + minute) * 60000).toISOString()
      expect(saved.startsAt).toBe(utc(18, 30))
      expect(saved.endsAt).toBe(utc(20, 0))
      expect(saved.level).toBe("advanced")
      expect(saved.notes).toBe("Bring an apron")
    } finally {
      await cleanUp(course)
    }
  })

  test("a time that is not valid stays typed and is not saved in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "published")
    const date = year() + "-01-15"
    try {
      await signIn(page, baseURL!, lang, staff)
      const form = page.locator(".cff-create")
      await page.locator(".cff-add").press("Enter")
      await page.selectOption("#add-course", String(course.id))
      await expect(form.getByText(LOADING)).toHaveCount(0)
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
      await page.keyboard.press("Tab")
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
      await page.keyboard.press("Tab")
      await form.locator("button[type=submit]").click()
      await page.waitForURL(/class=\d+/)
      expect((await payload.find({ collection: "sessions", where: { course: { equals: course.id } } })).totalDocs).toBe(1)
    } finally {
      await cleanUp(course)
    }
  })

  test("the date: Enter keeps what was typed, the calendar closes, the list keeps its scroll in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    await signIn(page, baseURL!, lang, staff)
    await page.setViewportSize({ width: 1440, height: 900 })
    const form = page.locator(".cff-create")
    const popper = page.locator(".react-datepicker-popper")
    const date = page.locator("#add-date")
    await page.locator(".cff-add").press("Enter")
    await expect(form).toBeVisible()

    // Fix 2: a wrong date plus Enter is not turned into today.
    await date.fill("2027-13-4")
    await date.press("Enter")
    await expect(date).toHaveValue("2027-13-4")
    await expect(date).toHaveAttribute("aria-invalid", "true")
    await expect(page.locator("#err-date")).toBeVisible()
    await expect(popper).toHaveCount(0)
    // A valid typed date plus Enter keeps that date.
    const good = year() + "-01-15"
    await date.fill(good)
    await date.press("Enter")
    await expect(date).toHaveValue(longDay(lang, good))
    await expect(date).toHaveAttribute("aria-invalid", "false")
    // Fix 1: Enter then Tab: the date is correct, so it is not marked wrong.
    await page.keyboard.press("Tab")
    await expect(date).toHaveValue(longDay(lang, good))
    await expect(date).toHaveAttribute("aria-invalid", "false")
    await expect(page.locator("#err-date")).toHaveCount(0)
    // Fix 3: Enter in the empty box chooses nothing.
    await date.fill("")
    await date.press("Enter")
    await expect(date).toHaveValue("")
    // Choosing a day with the arrow keys and Enter inside the calendar still works.
    await date.fill("")
    await date.click()
    await expect(popper).toBeVisible()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("Enter")
    // The arrows start from today (the later of the browser's and Montréal's) and go down one week and right one day.
    const [browserDay, montrealDay] = await Promise.all([
      page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` }),
      page.evaluate(() => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montreal" }).format(new Date())),
    ])
    const startDay = browserDay > montrealDay ? browserDay : montrealDay
    const reached = new Date(Date.parse(startDay + "T00:00:00Z") + 8 * 86400000).toISOString().slice(0, 10)
    await expect(date).toHaveValue(longDay(lang, reached))
    await expect(popper).toHaveCount(0)
    // Fix 1: a day chosen in the calendar, then leaving, is not marked wrong. A second visit neither.
    await date.press("Tab")
    await expect(date).toHaveAttribute("aria-invalid", "false")
    await expect(page.locator("#err-date")).toHaveCount(0)
    await date.focus()
    await date.press("Tab")
    await expect(date).toHaveAttribute("aria-invalid", "false")
    await expect(page.locator("#err-date")).toHaveCount(0)

    // Fix 2: the calendar closes as soon as the typed date is valid, and when focus goes by Tab, a click or code.
    await date.fill(good)
    await expect(popper).toHaveCount(0)
    await date.click()
    await expect(popper).toBeVisible()
    await page.keyboard.press("Tab")
    await expect(popper).toHaveCount(0)
    await date.click()
    await expect(popper).toBeVisible()
    await page.locator("#add-capacity").click()
    await expect(popper).toHaveCount(0)
    await date.click()
    await expect(popper).toBeVisible()
    await page.locator("#add-start").focus()
    await expect(popper).toHaveCount(0)
    await date.click()
    await expect(popper).toBeVisible()
    await date.evaluate(el => (el as HTMLInputElement).blur())
    await expect(popper).toHaveCount(0)
    // It no longer covers the button.
    await expect(form.locator("button[type=submit]")).toBeVisible()
    await form.locator("button[type=submit]").click({ trial: true })

    // Typing key by key: after the last digit the calendar is closed, the focus stays, and Backspace edits.
    await date.fill("")
    await date.click()
    await date.pressSequentially(good)
    await expect(popper).toHaveCount(0)
    await expect(date).toBeFocused()
    await expect(date).toHaveValue(good)
    await page.keyboard.press("Backspace")
    await expect(date).toHaveValue(good.slice(0, -1))
    // The same after Enter on a wrong date.
    await date.fill("")
    await date.pressSequentially("2027-13-4")
    await page.keyboard.press("Enter")
    await expect(date).toBeFocused()
    await expect(popper).toHaveCount(0)
    await page.keyboard.press("Backspace")
    await expect(date).toHaveValue("2027-13-")

    // Fix 4: scrolling the time list by hand is not undone.
    const start = page.locator("#add-start")
    await start.fill("18:30")
    await start.press("Tab")
    await start.click()
    const list: Locator = page.getByRole("listbox")
    await expect(list).toBeVisible()
    await list.evaluate(el => { el.scrollTop = 0; el.dispatchEvent(new Event("scroll")) })
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    expect(await list.evaluate(el => el.scrollTop)).toBe(0)
  })

  test("every way out asks first in " + lang, async ({ page, baseURL, staff }) => {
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
        await openDetails(page, "#add-city")
        await page.fill("#add-city", "Québec")
      }
      const wayOut: Record<string, () => Promise<unknown>> = {
        "another class": () => page.locator("a[data-class-id]").first().click(),
        "the menu": () => page.locator("nav a[href^='/admin/collections/']").first().click(),
        "the panel's close": () => page.locator(".cff-panel__close").click(),
        "next week": () => page.getByRole("link", { name: /^(Next week|Semana siguiente)$/ }).click(),
        "a search result": async () => {
          const box = page.locator(".cff-top [role=combobox]")
          await box.fill("Test in_person")
          await page.locator("#cff-results [aria-selected=true]").click()
        },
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
      const [tab] = await Promise.all([page.context().waitForEvent("page"), page.locator("a[data-class-id]").first().click({ modifiers: ["ControlOrMeta"] })])
      await tab.close()
      await expect(dialog).toBeHidden()
      await expect(form).toBeVisible()

      // A link for this very tab asks, even when it says _top or _parent.
      for (const target of ["_top", "_PARENT"]) {
        await page.locator("a[data-class-id]").first().evaluate((a, t) => a.setAttribute("target", t), target)
        await page.locator("a[data-class-id]").first().click()
        await expect(dialog, target).toBeVisible()
        await dialog.locator(".cff-keep__main").click()
        await expect(form).toBeVisible()
      }

    } finally {
      await cleanUp(course)
    }
  })

  test("a failed save keeps everything typed, and a save that worked doesn't ask in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "published")
    try {
      await signIn(page, baseURL!, lang, staff)
      const form = page.locator(".cff-create")
      const dialog = page.locator("dialog.cff-keep")
      await page.locator(".cff-add").press("Enter")
      await expect(form).toBeVisible()
      // The course sets the location, so the city is typed after it has loaded.
      await page.selectOption("#add-course", String(course.id))
      await expect(form.getByText(LOADING)).toHaveCount(0)
      await openDetails(page, "#add-city")
      await page.fill("#add-city", "Québec")
      await page.fill("#add-date", year() + "-01-15")
      await page.fill("#add-start", "6:30 p.m.")
      await page.fill("#add-end", "8:15 p.m.")
      await page.keyboard.press("Tab")
      await page.fill("#add-capacity", "8")
      const refused = await failNextSave(page)
      await form.locator("button[type=submit]").click()
      await refused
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
      await cleanUp(course)
    }
  })

  test("Back and Forward keep what was typed, and the draft is cleared when it should be in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "published")
    const date = year() + "-01-15"
    try {
      await signIn(page, baseURL!, lang, staff)
      const form = page.locator(".cff-create")
      const dialog = page.locator("dialog.cff-keep")
      const add = page.locator(".cff-add")
      await add.press("Enter")
      await expect(form).toBeVisible()
      await expect(restoredLine(page)).toBeEmpty()
      await fillAll(page, lang, course.id, date)

      // Back leaves without asking. Opening it again brings every value back, with the line and a way to start over.
      await page.goBack()
      await expect(form).toHaveCount(0)
      await expect(dialog).toHaveCount(0)
      await page.goForward()
      await expect(form).toBeVisible()
      await expect(restoredLine(page)).toContainText(keptText(lang))
      await expectFilled(page, lang, course.id, date)
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.screenshot({ path: `test-results/w6-11a/restored-${lang}-${width}.png` })
      }
      // Via the button too, in the same tab.
      await page.goBack()
      await expect(form).toHaveCount(0)
      await add.press("Enter")
      await expect(form).toBeVisible()
      await expectFilled(page, lang, course.id, date)
      // It counts as typed: a way out asks.
      await page.locator(".cff-panel__close").click()
      await expect(dialog).toBeVisible()
      await dialog.locator(".cff-keep__main").click()
      await expectFilled(page, lang, course.id, date)

      // A failed save keeps the draft.
      const refused = await failNextSave(page)
      await form.locator("button[type=submit]").click()
      await refused
      await expect(form.getByRole("alert")).toBeVisible()
      await page.goBack()
      await expect(form).toHaveCount(0)
      await page.goForward()
      await expectFilled(page, lang, course.id, date)

      // Start over: the values the panel opens with, and nothing comes back afterwards.
      await restoredLine(page).getByRole("button", { name: startOver(lang) }).click()
      await expect(restoredLine(page)).toBeEmpty()
      await expectEmpty(page)
      await expect.poll(() => draftKeys(page)).toEqual([])
      await page.goBack()
      await page.goForward()
      await expectEmpty(page)
      await expect(restoredLine(page)).toBeEmpty()
      expect(await draftKeys(page)).toEqual([])
    } finally {
      await cleanUp(course)
    }
  })

  test("Discard and a save that worked clear the draft in " + lang, async ({ page, baseURL, staff }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const course = await makeCourse(payload, "in_person", "published")
    const date = year() + "-01-15"
    try {
      await signIn(page, baseURL!, lang, staff)
      const form = page.locator(".cff-create")
      const dialog = page.locator("dialog.cff-keep")
      const add = page.locator(".cff-add")
      await add.press("Enter")
      await expect(form).toBeVisible()

      // Discard clears it.
      await fillAll(page, lang, course.id, date)
      await expect.poll(() => draftKeys(page)).toHaveLength(1)
      await page.locator("nav a[href^='/admin/collections/']").first().click()
      await dialog.getByRole("button", { name: /Discard|Descartar/ }).click()
      await expect(form).toHaveCount(0)
      await page.goto("/admin")
      await add.press("Enter")
      await expect(form).toBeVisible()
      await expectEmpty(page)
      await expect(restoredLine(page)).toBeEmpty()
      expect(await draftKeys(page)).toEqual([])

      // A save that worked clears it.
      await fillAll(page, lang, course.id, date)
      await form.locator("button[type=submit]").click()
      await page.waitForURL(/class=\d+/)
      expect(await draftKeys(page)).toEqual([])
      await page.goto("/admin")
      await add.press("Enter")
      await expect(form).toBeVisible()
      await expectEmpty(page)
      await expect(restoredLine(page)).toBeEmpty()
      expect(await draftKeys(page)).toEqual([])
    } finally {
      await cleanUp(course)
    }
  })
}

import type { Page } from "@playwright/test"

import { getTestPayload, uid } from "../test/integration"
import { makePaidOrder, makeSeat } from "../test/portal-fixtures"
import { expect, test } from "./fixtures"

/**
 * W6-03: the Classes list, the Waitlist and the login page.
 * Needs a throwaway database and a seeded staff user (E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD).
 * Pictures go to test-results/w6-03 (CI artifact) at 390 and 1440 px, in Spanish and English.
 * They live in their own tests, outside the serial group, so one failed check cannot lose them.
 */
const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD, TEST_DATABASE_URL } = process.env
test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD || !TEST_DATABASE_URL, "needs a throwaway database and seeded staff creds")

type Lang = "es" | "en"
const WORDS = {
  es: {
    classes: "Clases", waitlist: "Lista de espera", upcoming: "Próximas", slow: "Se llenan despacio", waiting: "Con gente en espera", past: "Pasadas", cancelled: "Canceladas",
    wWaiting: "En espera", wEmailed: "Avisadas", wAll: "Todas", close: "Cerrar", openEntry: "Abrir la inscripción", add: "Añadir clase", wrong: /incorrect|inválid|no son correct/i,
  },
  en: {
    classes: "Classes", waitlist: "Waitlist", upcoming: "Upcoming", slow: "Filling slowly", waiting: "With people waiting", past: "Past", cancelled: "Cancelled",
    wWaiting: "Waiting", wEmailed: "Emailed", wAll: "All", close: "Close", openEntry: "Open entry", add: "Add class", wrong: /incorrect|invalid/i,
  },
} as const

async function login(page: Page, lang: Lang, baseURL: string) {
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
  await page.goto("/admin/login")
  await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
  await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/, { timeout: 30_000 })
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
/** Table headers and cells whose text is cut with "…". Names of people and classes (bold) may be. */
const cutOff = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("table.cff-table :is(th, td:not(:has(b)))"))
      .filter((el) => el.scrollWidth > el.clientWidth)
      .map((el) => el.textContent),
  )
/** Payload changes the address just after a page shows and the list corrects it. Wait until it has been still for 500 ms. */
const addressSettled = async (page: Page) => {
  let last = ""
  let since = Date.now()
  await expect
    .poll(() => {
      if (page.url() !== last) {
        last = page.url()
        since = Date.now()
      }
      return Date.now() - since >= 500
    }, { intervals: [50] })
    .toBe(true)
}
const settle = (page: Page) => page.evaluate(() => document.fonts.ready.then(() => undefined))
const DAY = 86_400_000

async function makeClass(offsetDays: number, opts: { status?: "scheduled" | "cancelled"; capacity?: number } = {}) {
  const payload = await getTestPayload()
  const [course] = (await payload.find({ collection: "courses", where: { format: { equals: "in_person" } }, limit: 1, depth: 0 })).docs
  if (!course) throw new Error("W6-03 test needs a seeded in-person course")
  const startsAt = new Date(Date.now() + offsetDays * DAY)
  const session = await payload.create({
    collection: "sessions",
    data: { course: course.id, startsAt: startsAt.toISOString(), endsAt: new Date(+startsAt + 3 * 3_600_000).toISOString(), capacity: opts.capacity ?? 8, status: opts.status ?? "scheduled" },
  })
  return { payload, course, session }
}

/** An upcoming class with one confirmed seat of eight (so it is "filling slowly") and one person waiting. Fictional data. */
async function makeBusyClass() {
  const { payload, course, session } = await makeClass(2)
  const customer = await payload.create({ collection: "customers", data: { email: `w6-${uid()}@example.com`, preferredLocale: "en", firstName: "Camille", lastName: "Fontaine" }, overrideAccess: true })
  const order = await makePaidOrder(payload, customer.id, course as never, { sessionId: session.id })
  const seat = await makeSeat(payload, { sessionId: session.id, customerId: customer.id, orderId: order.id, index: 0, attendeeName: "Camille Fontaine" })
  const entry = await payload.create({ collection: "waitlist-entries", data: { session: session.id, email: `w6-wait-${uid()}@example.com`, locale: "en", status: "waiting" }, overrideAccess: true })
  return {
    id: session.id,
    courseTitle: String(course.title),
    startsAt: String(session.startsAt),
    async remove() {
      const del = (collection: "enrollments" | "orders" | "customers" | "waitlist-entries" | "sessions", id: number) => payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
      await del("enrollments", seat.id)
      await del("waitlist-entries", entry.id)
      await del("orders", order.id)
      await del("customers", customer.id)
      await del("sessions", session.id)
    },
  }
}

test.describe.serial("W6-03 admin lists", () => {
  let busy: Awaited<ReturnType<typeof makeBusyClass>>
  let pastId: number
  let cancelledId: number

  test.beforeAll(async () => {
    busy = await makeBusyClass()
    pastId = (await makeClass(-3)).session.id
    cancelledId = (await makeClass(4, { status: "cancelled" })).session.id
  })
  test.afterAll(async () => {
    const payload = await getTestPayload()
    await busy?.remove()
    for (const id of [pastId, cancelledId]) if (id) await payload.delete({ collection: "sessions", id }).catch(() => undefined)
  })

  for (const lang of ["es", "en"] as const) {
    const w = WORDS[lang]

    test(`${lang}: Classes has one title, one add button, filters as links and valid fallbacks`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin/collections/sessions")
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(w.classes)
      await expect(page.getByRole("link", { name: w.add })).toHaveCount(1)
      await expect(page.getByRole("link", { name: /^(\+ )?(Create new|Crear nuevo)/ })).toHaveCount(0)

      const filters = page.getByRole("navigation", { name: lang === "es" ? "Mostrar" : "Show" })
      await expect(filters.getByRole("link")).toHaveText([
        new RegExp(`^${w.upcoming} \\d+$`), new RegExp(`^${w.slow} \\d+$`), new RegExp(`^${w.waiting} \\d+$`), new RegExp(`^${w.past} \\d+$`), new RegExp(`^${w.cancelled} \\d+$`),
      ])
      await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${w.upcoming}`))

      // Each filter: the URL holds it, the current link says so, and a count of 0 shows its own sentence.
      for (const [label, key] of [[w.slow, "slow"], [w.waiting, "waiting"], [w.past, "past"], [w.cancelled, "cancelled"], [w.upcoming, "upcoming"]] as const) {
        const link = filters.getByRole("link", { name: new RegExp(`^${label} \\d+$`) })
        const count = Number((await link.textContent())!.match(/(\d+)$/)![1])
        await link.click()
        // Exactly this address: Payload adds its own values and puts back old ones.
        await expect(page).toHaveURL(`/admin/collections/sessions${key === "upcoming" ? "" : `?filter=${key}`}`)
        await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${label}`))
        if (count === 0) await expect(page.locator(".cff-empty")).toBeVisible()
        else await expect(page.locator("table.cff-table tbody tr").first()).toBeVisible()
      }

      // Invalid values fall back to the first filter and the first page.
      await page.goto("/admin/collections/sessions?filter=nonsense&page=abc&class=xyz")
      await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${w.upcoming}`))
      await expect(page.locator(".cff-panel")).toHaveCount(0)
      await expect(page.locator("main [role=alert]")).toHaveCount(0)
    })

    test(`${lang}: a class opens in the panel, Close returns focus, Back works`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin/collections/sessions")
      const row = page.locator(`table.cff-table a[data-class-id="${busy.id}"]`)
      await expect(row).toBeVisible()
      expect(await cutOff(page)).toEqual([])
      await row.click()
      await expect(page).toHaveURL(new RegExp(`class=${busy.id}`))
      const panel = page.locator(".cff-panel")
      await expect(panel).toBeVisible()
      expect((await page.locator(".cff-home__side").boundingBox())?.width).toBe(368)
      await expect(panel.getByRole("link", { name: /^(Open class|Abrir la clase)$/ })).toHaveAttribute("href", `/admin/collections/sessions/${busy.id}`)
      expect(await sideways(page)).toBeLessThanOrEqual(0)

      await panel.getByRole("link", { name: w.close }).click()
      await expect(page).toHaveURL("/admin/collections/sessions")
      await expect(row).toBeFocused()
      await addressSettled(page)
      await page.goBack()
      await expect(panel).toBeVisible()
      await addressSettled(page)
      await expect(page).toHaveURL(`/admin/collections/sessions?class=${busy.id}`)
      await page.goBack()
      await expect(panel).toHaveCount(0)
      await addressSettled(page)
      await expect(page).toHaveURL("/admin/collections/sessions")

      // The class is "filling slowly" (1 of 8) and has someone waiting, so it is in both filters.
      for (const key of ["slow", "waiting"]) {
        await page.goto(`/admin/collections/sessions?filter=${key}`)
        await expect(page.locator(`table.cff-table a[data-class-id="${busy.id}"]`)).toBeVisible()
      }
      await page.goto("/admin/collections/sessions?filter=past")
      await expect(page.locator(`table.cff-table a[data-class-id="${pastId}"]`)).toBeVisible()
      await page.goto("/admin/collections/sessions?filter=cancelled")
      await expect(page.locator(`table.cff-table a[data-class-id="${cancelledId}"]`)).toBeVisible()
    })

    test(`${lang}: Waitlist filters, row opens the class, a named link opens the entry`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin/collections/waitlist-entries")
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(w.waitlist)
      await expect(page.getByRole("link", { name: /^(\+ )?(Create new|Crear nuevo)/ })).toHaveCount(0)
      const filters = page.getByRole("navigation", { name: lang === "es" ? "Mostrar" : "Show" })
      await expect(filters.getByRole("link")).toHaveText([new RegExp(`^${w.wWaiting} \\d+$`), new RegExp(`^${w.wEmailed} \\d+$`), new RegExp(`^${w.wAll} \\d+$`)])
      await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${w.wWaiting}`))
      expect(await cutOff(page)).toEqual([])

      const row = page.locator(`table.cff-table a[data-class-id="${busy.id}"]`).first()
      await row.click()
      await expect(page).toHaveURL(new RegExp(`class=${busy.id}`))
      await expect(page.locator(".cff-panel")).toBeVisible()
      await page.locator(".cff-panel").getByRole("link", { name: w.close }).click()
      await expect(row).toBeFocused()

      const entry = page.locator("table.cff-table").getByRole("link", { name: new RegExp(`^${w.openEntry}`) }).first()
      await expect(entry).toHaveAttribute("href", /\/admin\/collections\/waitlist-entries\/\d+$/)
      await expect(page.locator("main")).not.toContainText(/\b(offer|held|oferta|reservad)/i)

      for (const label of [w.wEmailed, w.wAll]) {
        await filters.getByRole("link", { name: new RegExp(`^${label} \\d+$`) }).click()
        await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${label}`))
      }
      await page.goto("/admin/collections/waitlist-entries?filter=nonsense")
      await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${w.wWaiting}`))
    })

    test(`${lang}: a wrong password shows a readable message`, async ({ page, baseURL }) => {
      await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL! }])
      await page.goto("/admin/login")
      await expect(page.getByLabel(/email|correo/i)).toHaveAttribute("autocomplete", /email|username/)
      await expect(page.locator("input#field-password")).toHaveAttribute("autocomplete", /password/)
      await expect(page.locator("body")).not.toContainText(/panel de gestión/i)
      await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
      await page.locator("input#field-password").fill("not-the-password")
      await page.locator("input#field-password").press("Enter")
      await expect(page.locator(".Toastify, [role=alert], .toast-error").filter({ hasText: w.wrong }).first()).toBeVisible()
      await expect(page).toHaveURL(/\/admin\/login/)
    })
  }

  test("no sideways scroll on both lists, with and without the panel, and on the edit screen", async ({ page, baseURL }) => {
    test.setTimeout(120_000) // 30 page loads: over 30 seconds on a slow CI machine
    await login(page, "es", baseURL!)
    const paths = [
      "/admin/collections/sessions", `/admin/collections/sessions?class=${busy.id}`, "/admin/collections/waitlist-entries",
      `/admin/collections/waitlist-entries?class=${busy.id}`, `/admin/collections/sessions/${busy.id}`,
    ]
    for (const path of paths) {
      for (const width of [320, 390, 768, 1024, 1180, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(path)
        await settle(page)
        await expect.poll(() => sideways(page), { message: `${path} at ${width}px` }).toBeLessThanOrEqual(0)
      }
    }
  })

  test("class edit: one title with the course and the date, and the last-modified line fits", async ({ page, baseURL }) => {
    await login(page, "en", baseURL!)
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/admin/collections/sessions/${busy.id}`)
      await settle(page)
      await expect(page.locator("h1.doc-header__title")).toBeVisible()
      await expect(page.locator("h1:visible")).toHaveCount(1)
      // The course and the date, in the one visible heading.
      // Checked apart: the course name comes before the first comma, the date (with digits) after it.
      // Compared with the fixture's real course name and start date, not just its shape.
      const [namePart, ...rest] = (await page.locator("h1.doc-header__title").innerText()).split(",")
      expect((namePart ?? "").trim(),`course name at ${width}px`).toBe(busy.courseTitle.trim())
      const start = new Date(busy.startsAt)
      const days = [start.getUTCDate(), start.getDate(), Number(start.toLocaleDateString("en", { day: "numeric", timeZone: "Europe/Paris" }))]
      expect(rest.join(",").match(/\d+/g)?.map(Number) ?? [], `date at ${width}px`).toEqual(expect.arrayContaining([expect.any(Number)]))
      expect(days.some((d) => new RegExp(`\\b${d}\\b`).test(rest.join(","))), `start day ${days.join("/")} in "${rest.join(",")}"`).toBe(true)
      const cut = await page.locator(".doc-controls__meta, .doc-controls__content").evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length)
      expect(cut, `last-modified line cut at ${width}px`).toBe(0)
    }
  })

  test("a signed-out visitor is sent to the login page", async ({ page }) => {
    await page.context().clearCookies()
    for (const path of ["/admin/collections/sessions", "/admin/collections/waitlist-entries"]) {
      await page.goto(path)
      await page.waitForURL(/\/admin\/login/, { timeout: 15_000 })
    }
  })
})

/* ── Pictures: one test per language and width, outside the serial group ─────────────────── */
test.describe("W6-03 pictures", () => {
  let busy: Awaited<ReturnType<typeof makeBusyClass>>
  test.beforeAll(async () => {
    busy = await makeBusyClass()
  })
  test.afterAll(async () => {
    await busy?.remove()
  })

  for (const lang of ["es", "en"] as const) {
    for (const width of [390, 1440] as const) {
      test(`pictures ${lang} ${width}`, async ({ page, baseURL }) => {
        const dir = "test-results/w6-03"
        const shot = (name: string) => page.screenshot({ path: `${dir}/${name}-${lang}-${width}.png`, fullPage: width !== 390 })

        // The login page, signed out, first.
        await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL! }])
        await page.setViewportSize({ width, height: 900 })
        await page.goto("/admin/login")
        await expect(page.locator("input#field-email")).toBeVisible()
        await shot("login")

        await login(page, lang, baseURL!)
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        for (const [name, path] of [
          ["classes", "/admin/collections/sessions"],
          ["classes-panel", `/admin/collections/sessions?class=${busy.id}`],
          ["waitlist", "/admin/collections/waitlist-entries"],
          ["class-edit", `/admin/collections/sessions/${busy.id}`],
        ] as const) {
          await page.goto(path)
          await expect(page.locator(".cff-add")).toBeVisible()
          await settle(page)
          await shot(name)
        }
      })
    }
  }
})

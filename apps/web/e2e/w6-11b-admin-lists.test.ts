import { expect, test, type Page } from "./fixtures"

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD } = process.env

/**
 * W6-11b: every list has the look of Classes and Orders, and at most one main button per screen.
 * Payload's own title and labels show for a moment before ours: every check waits (`toHaveText`,
 * `toHaveCount`, `expect.poll`), never a single read. Needs a seeded database and staff login,
 * so only CI runs it.
 */

type Screen = { path: string; title: RegExp; button: RegExp | null; translated: boolean }

const SCREENS: Screen[] = [
  { path: "/admin", title: /./, button: /^(Add class|Añadir clase)$/, translated: false },
  { path: "/admin/collections/sessions", title: /^(Classes|Clases)$/, button: /^(Add class|Añadir clase)$/, translated: false },
  { path: "/admin/collections/waitlist-entries", title: /./, button: null, translated: false },
  { path: "/admin/collections/orders", title: /^(Orders|Pedidos)$/, button: null, translated: false },
  { path: "/admin/collections/customers", title: /^(Customers|Clientes)$/, button: null, translated: false },
  { path: "/admin/collections/courses", title: /^(Courses|Cursos)$/, button: /^(Add course|Añadir curso)$/, translated: true },
  { path: "/admin/collections/lessons", title: /^(Lessons|Lecciones)$/, button: /^(Add lesson|Añadir lección)$/, translated: true },
  { path: "/admin/collections/comments", title: /^(Comments|Comentarios)$/, button: /^(Add comment|Añadir comentario)$/, translated: false },
  { path: "/admin/collections/discount-codes", title: /./, button: /^(Add discount code|Añadir código de descuento)$/, translated: false },
  { path: "/admin/collections/pages", title: /^(Pages|Páginas)$/, button: /^(Add page|Añadir página)$/, translated: true },
  { path: "/admin/collections/media", title: /^(Images|Imágenes)$/, button: /^(Add image|Añadir imagen)$/, translated: true },
]

const OWN_SCREEN = ["/admin", "/admin/collections/sessions", "/admin/collections/waitlist-entries", "/admin/collections/orders", "/admin/collections/customers"]
const NATIVE = SCREENS.filter((s) => !OWN_SCREEN.includes(s.path))

type Lang = "es" | "en"

async function login(page: Page, baseURL: string, lang: Lang = "en") {
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
  await page.goto("/admin/login")
  await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
  await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin(\/)?$/, { timeout: 20_000 })
}

/** The course name (title cell) of every row, in order. Not by position: saved columns can change the order. */
const firstCells = (page: Page) => page.locator(".collection-list table tbody tr td.cell-title").allInnerTexts()

/** The columns each list shows by default (`admin.defaultColumns`), to put back after a test changes them. */
const DEFAULT_COLUMNS: Record<string, string[]> = {
  courses: ["title", "format", "priceDollars", "status"],
  comments: ["body", "status", "lesson", "customer", "createdAt"],
  enrollments: ["session", "status", "customer", "attendeeName", "seatAmount", "attendance"],
}

test.describe("admin lists: one look, one main button", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  test("each screen has at most one main button, with the right name", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const s of SCREENS) {
      await page.goto(s.path)
      await expect(page.locator("nav.cff-nav"), `${s.path}: menu`).toBeVisible()
      const main = page.locator("main .cff-add, .cff-listhead .cff-add, .cff-view .cff-add")
      await expect(main, `${s.path}: main buttons`).toHaveCount(s.button ? 1 : 0)
      if (s.button) await expect(main, `${s.path}: button name`).toHaveText(s.button)
      await expect(page.locator(".cff-top .cff-add"), `${s.path}: nothing in the top bar`).toHaveCount(0)
      await expect(page.locator(".list-create-new-doc__create-new-button:visible, .no-results__actions .btn:visible"), `${s.path}: no second create button`).toHaveCount(0)
    }
  })

  test("the main button is white on purple in every state, on Home, Classes and Courses", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    const WHITE = "rgb(255, 255, 255)"
    for (const path of ["/admin", "/admin/collections/sessions", "/admin/collections/courses"]) {
      await page.goto(path)
      const add = page.locator(".cff-add")
      await expect(add, `${path}: button`).toHaveCount(1)
      await expect(add, `${path}: rest`).toHaveCSS("color", WHITE)
      await add.hover()
      await expect(add, `${path}: hover`).toHaveCSS("color", WHITE)
      await page.mouse.move(0, 0)
      await page.keyboard.press("Tab")
      await add.focus()
      await expect(add, `${path}: focus`).toBeFocused()
      await expect(add, `${path}: focus colour`).toHaveCSS("color", WHITE)
    }
    // While the panel is open the button is the quiet "current" one, on purpose.
    await page.goto("/admin")
    await page.locator(".cff-add").press("Enter")
    await expect(page.locator(".cff-add")).toHaveAttribute("aria-current", "true")
    await expect(page.locator(".cff-add")).toHaveCSS("color", "rgb(115, 64, 141)")
  })

  test("Payload's own lists have one title, no breadcrumb and plain column headers", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const s of NATIVE) {
      await page.goto(s.path)
      await expect(page.locator(".cff-listhead h1"), `${s.path}: title`).toHaveText(s.title)
      await expect(page.locator("h1:visible"), `${s.path}: one visible title`).toHaveCount(1)
      await expect(page.locator(".app-header .step-nav:visible"), `${s.path}: no breadcrumb`).toHaveCount(0)
      // The content language choice appears only where the list shows translated text.
      await expect(page.locator(".app-header__localizer:visible"), `${s.path}: content language`).toHaveCount(s.translated ? 1 : 0)
      const header = page.locator(".table th").first()
      if (await page.locator(".table").count()) {
        await expect(header, `${s.path}: no capitals`).toHaveCSS("text-transform", "none")
        await expect(page.locator(".table").first(), `${s.path}: no box`).toHaveCSS("border-top-width", "0px")
      }
    }
  })

  test("the title, the search and the table start at the left edge of Classes and Orders", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    const left = async (path: string, selector: string) => {
      await page.goto(path)
      const box = await page.locator(selector).first().boundingBox()
      return Math.round(box!.x)
    }
    const classes = await left("/admin/collections/orders", ".cff-view h1")
    for (const s of NATIVE) {
      expect(await left(s.path, ".cff-listhead h1"), `${s.path}: title`).toBe(classes)
      const icon = await page.locator(".search-bar .icon--search").first().boundingBox()
      expect(Math.abs(Math.round(icon!.x) - classes), `${s.path}: search icon`).toBeLessThanOrEqual(2)
      const table = page.locator(".table").first()
      if (await table.count()) {
        const box = await table.boundingBox()
        expect(Math.abs(Math.round(box!.x) - classes), `${s.path}: table`).toBeLessThanOrEqual(2)
      }
    }
  })

  test("empty checkboxes in the rows have a border with 3:1 contrast", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/admin/collections/courses")
    const box = page.locator(".collection-list .checkbox-input:not(.checkbox-input--checked) .checkbox-input__input").first()
    await expect(box).toBeVisible()
    await expect(box).toHaveCSS("border-top-color", "rgb(133, 125, 143)")
    // Chromium rounds 1.5px to 1px at normal pixel density: at least 1px.
    const width = await box.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth))
    expect(width).toBeGreaterThanOrEqual(1)
  })

  test("the language label of edit screens keeps its own look", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/admin/collections/lessons/create")
    const label = page.locator(".localizer-button__label").first()
    await expect(label).toHaveCSS("text-transform", "uppercase")
    await page.goto("/admin/collections/lessons")
    await expect(page.locator(".cff-listhead h1")).toBeVisible()
    await expect(page.locator(".localizer-button__label").first()).toHaveCSS("text-transform", "none")
  })

  test("every row of every list links to its record, whichever column comes first", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    const lists: { slug: string; columns?: string[] }[] = [
      { slug: "courses" },
      { slug: "courses", columns: ["status", "title"] },
      { slug: "lessons" },
      { slug: "comments" },
      { slug: "comments", columns: ["status", "body"] },
      { slug: "discount-codes" },
      { slug: "pages" },
      { slug: "media" },
      { slug: "enrollments" },
      { slug: "enrollments", columns: ["status", "session"] },
    ]
    try {
      for (const { slug, columns } of lists) {
        const query = columns ? `?columns=${encodeURIComponent(JSON.stringify(columns))}` : ""
        await page.goto(`/admin/collections/${slug}${query}`)
        await expect(page.locator(".cff-listhead h1"), `${slug}: page`).toBeVisible()
        // Wait until the table or the empty state is there before counting.
        await expect(page.locator(".collection-list table, .no-results").first()).toBeVisible()
        const rows = page.locator(".collection-list table tbody tr")
        const count = await rows.count()
        if (!count) continue // nothing seeded in this list: nothing to link
        // The link must be in the first data cell (the one after the row checkbox), not anywhere in the row.
        const linked = rows.filter({ has: page.locator(`td:nth-child(2) a[href*="/admin/collections/${slug}/"]`) })
        await expect(linked, `${slug} ${columns?.join(",") ?? "default"}: rows with a link in the first cell`).toHaveCount(count)
      }
    } finally {
      // Payload saves the chosen columns for the user: put the defaults back for the tests after this one.
      for (const [slug, defaults] of Object.entries(DEFAULT_COLUMNS)) {
        await page.goto(`/admin/collections/${slug}?columns=${encodeURIComponent(JSON.stringify(defaults))}`)
        await expect(page.locator(".cff-listhead h1"), `${slug}: columns restored`).toBeVisible()
      }
    }
  })

  test("Courses: one title, one button, search, sort and filters work", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/admin/collections/courses")
    await expect(page.locator(".cff-listhead h1")).toHaveText(/^(Courses|Cursos)$/)
    await expect(page.locator(".cff-add")).toHaveCount(1)
    await expect(page.locator(".list-controls")).toBeVisible()
    await expect(page.locator(".collection-list table tbody tr").first()).toBeVisible()

    // Search: type the name of the first course, every row left contains it; nonsense finds nothing.
    const name = (await firstCells(page))[0]!.trim()
    const search = page.locator(".search-filter input")
    await search.fill(name)
    await expect(page).toHaveURL(/search=/)
    await expect.poll(async () => (await firstCells(page)).length).toBeGreaterThan(0)
    await expect
      .poll(async () => (await firstCells(page)).every((t) => t.toLowerCase().includes(name.toLowerCase())))
      .toBe(true)
    await search.fill("zzqxj-no-such-course")
    await expect(page.locator(".collection-list table tbody tr")).toHaveCount(0)
    await search.fill("")
    await expect(page.locator(".collection-list table tbody tr").first()).toBeVisible()

    // Sort: compare two seeded courses (French names, so pin locale=fr), not the whole list:
    // page 1 differs between the two orders when there are more than 10 courses.
    const first = "Gâteaux de fête"
    const second = "Les bases de la pâtisserie"
    // Both names must be found; -1 means "not on the page yet", so the poll keeps waiting.
    const order = async () => {
      const names = (await firstCells(page)).map((t) => t.trim())
      const a = names.indexOf(first)
      const b = names.indexOf(second)
      if (a < 0 || b < 0) return "missing"
      return a < b ? "first-before-second" : "second-before-first"
    }
    try {
      await page.goto("/admin/collections/courses?limit=100&locale=fr")
      const title = page.locator("th#heading-title")
      await title.locator(".sort-column__asc").click()
      await expect(page).toHaveURL(/sort=title(&|$)/)
      await expect.poll(order).toBe("first-before-second")
      await title.locator(".sort-column__desc").click()
      await expect(page).toHaveURL(/sort=-title/)
      await expect.poll(order).toBe("second-before-first")
    } finally {
      // Payload saves the limit for the user: put the default back.
      await page.goto("/admin/collections/courses?limit=10")
      await expect(page.locator(".cff-listhead h1")).toBeVisible()
    }

    // Filter by status.
    await page.goto("/admin/collections/courses")
    await page.locator(".cff-listhead__filters button").nth(1).click()
    await expect(page).toHaveURL(/where%5Bstatus%5D%5Bequals%5D=draft/)
    await expect(page.locator(".cff-listhead__filters button.is-current")).toHaveCount(1)
  })

  test("no sideways scroll, and the main button stays on screen, at every width, in Spanish and English", async ({ page, baseURL }) => {
    test.setTimeout(240_000)
    await login(page, baseURL!)
    for (const lang of ["es", "en"] as const) {
      await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL! }])
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        for (const s of SCREENS) {
          await page.goto(s.path)
          await expect(page.locator("main, .collection-list").first(), `${s.path}: page`).toBeVisible()
          await expect
            .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
              message: `${s.path} at ${width}px (${lang}): sideways scroll`,
            })
            .toBeLessThanOrEqual(0)
          if (s.button) {
            const box = await page.locator(".cff-add").first().boundingBox()
            expect(box, `${s.path} at ${width}px (${lang}): main button`).not.toBeNull()
            expect(box!.x + box!.width, `${s.path} at ${width}px (${lang}): main button inside`).toBeLessThanOrEqual(width)
          }
        }
      }
    }
  })

  test("the main button is reached with Tab and used with Enter", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/admin/collections/pages")
    const add = page.locator(".cff-add")
    await expect(add).toHaveCount(1)
    await expect(page.locator(".cff-listhead h1")).toBeVisible()
    let reached = false
    for (let i = 0; i < 40 && !reached; i++) {
      await page.keyboard.press("Tab")
      reached = await add.evaluate((el) => el === document.activeElement)
    }
    expect(reached, "Tab reaches the main button").toBe(true)
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/admin\/collections\/pages\/create/)
  })
})

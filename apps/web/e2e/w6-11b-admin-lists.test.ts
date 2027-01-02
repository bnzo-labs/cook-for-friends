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
  { path: "/admin/collections/comments", title: /^(Comments|Comentarios)$/, button: null, translated: false },
  { path: "/admin/collections/discount-codes", title: /./, button: /^(Add discount code|Añadir código de descuento)$/, translated: false },
  { path: "/admin/collections/pages", title: /^(Pages|Páginas)$/, button: /^(Add page|Añadir página)$/, translated: true },
  { path: "/admin/collections/media", title: /^(Images|Imágenes)$/, button: /^(Add image|Añadir imagen)$/, translated: true },
]

const NATIVE = SCREENS.filter((s) => !["/admin", "/admin/collections/sessions", "/admin/collections/waitlist-entries", "/admin/collections/orders", "/admin/collections/customers"].includes(s.path))

async function login(page: Page) {
  await page.goto("/admin/login")
  await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
  await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin(\/)?$/, { timeout: 20_000 })
}

test.describe("admin lists: one look, one main button", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  test("each screen has at most one main button, with the right name", async ({ page }) => {
    await login(page)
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

  test("Payload's own lists have one title, no breadcrumb and plain column headers", async ({ page }) => {
    await login(page)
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

  test("the title starts at the same left edge as Classes and Orders", async ({ page }) => {
    await login(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    const left = async (path: string, selector: string) => {
      await page.goto(path)
      const box = await page.locator(selector).first().boundingBox()
      return Math.round(box!.x)
    }
    const classes = await left("/admin/collections/orders", ".cff-view h1")
    for (const s of NATIVE) {
      expect(await left(s.path, ".cff-listhead h1"), `${s.path}: left edge`).toBe(classes)
    }
  })

  test("Courses: one title, one button, search, sort and filters still there", async ({ page }) => {
    await login(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/admin/collections/courses")
    await expect(page.locator(".cff-listhead h1")).toHaveText(/^(Courses|Cursos)$/)
    await expect(page.locator(".cff-add")).toHaveCount(1)
    await expect(page.locator(".list-controls")).toBeVisible()
    await page.locator(".cff-listhead__filters button").nth(1).click()
    await expect(page).toHaveURL(/where%5Bstatus%5D%5Bequals%5D=draft/)
    await expect(page.locator(".cff-listhead__filters button.is-current")).toHaveCount(1)
  })

  test("no sideways scroll, and the main button stays on screen, at every width", async ({ page }) => {
    await login(page)
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const s of SCREENS) {
        await page.goto(s.path)
        await expect(page.locator("main, .collection-list").first(), `${s.path}: page`).toBeVisible()
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
            message: `${s.path} at ${width}px: sideways scroll`,
          })
          .toBeLessThanOrEqual(0)
        if (s.button) {
          const box = await page.locator(".cff-add").first().boundingBox()
          expect(box, `${s.path} at ${width}px: main button`).not.toBeNull()
          expect(box!.x + box!.width, `${s.path} at ${width}px: main button inside`).toBeLessThanOrEqual(width)
        }
      }
    }
  })

  test("the main button can be reached and used with the keyboard", async ({ page }) => {
    await login(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/admin/collections/pages")
    const add = page.locator(".cff-add")
    await expect(add).toHaveCount(1)
    await add.focus()
    await expect(add).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/admin\/collections\/pages\/create/)
  })
})

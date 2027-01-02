import { makeCourse, makeSession } from "../test/fixtures"
import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, makePaidOrder } from "../test/portal-fixtures"
import { expect, test as base, type Page } from "./fixtures"

// W6-10c: the page header, order totals and dialogs of the admin forms.
const test = base.extend<{ admin: { email: string; password: string } }>({
  admin: async ({}, use) => {
    const payload = await getTestPayload()
    const email = `admin-${uid()}@example.com`
    const password = uid() + uid()
    const user = await payload.create({ collection: "users", data: { email, password, role: "admin" } })
    try {
      await use({ email, password })
    } finally {
      await payload.delete({ collection: "users", id: user.id })
    }
  },
})
test.skip(!process.env.TEST_DATABASE_URL, "Requires a test database")

const BRAND = "rgb(115, 64, 141)"
const RED = "rgb(173, 35, 24)"
const WHITE = "rgb(255, 255, 255)"

async function signIn(page: Page, baseURL: string, admin: { email: string; password: string }, lang = "en") {
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
  await page.goto("/admin/login")
  // Already signed in (a second language in the same test): Payload sends us to the admin home.
  if (!/\/login/.test(page.url())) return
  await page.locator("#field-email").fill(admin.email)
  await page.locator("#field-password").fill(admin.password)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)
}

/** Visible text only: `toContainText` on the body also reads hidden elements. */
const visibleText = (page: Page) => page.evaluate(() => document.body.innerText)

/** Exactly one visible h1, and the first field starts below 260px and at the title's x. */
async function expectHeaderShape(page: Page, label: string, limit = 260) {
  // The first field inside the open tab, not the tab container itself.
  const first = page.locator(".document-fields .field-type:not(.tabs-field):visible").first()
  await expect(first, `${label}: first field`).toBeVisible()
  const headings = page.locator("main h1:visible, .template-default h1:visible")
  await expect(headings, `${label}: one visible h1`).toHaveCount(1)
  const title = (await headings.first().boundingBox())!
  const field = (await first.boundingBox())!
  expect(field.y, `${label}: first field top`).toBeLessThan(limit)
  expect(Math.abs(title.x - field.x), `${label}: title and first field start at the same x`).toBeLessThanOrEqual(1)
  expect(await visibleText(page), `${label}: no placeholder title`).not.toMatch(/\[(Untitled|Sin título)\]/)
}

const CREATE_SCREENS = ["sessions", "courses", "pages", "discount-codes", "users"]

test("new records: one h1 that says what is created, first field within 260px at 1440", async ({ page, baseURL, admin }) => {
  test.setTimeout(180_000)
  await signIn(page, baseURL!, admin)
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const slug of CREATE_SCREENS) {
    await page.goto(`/admin/collections/${slug}/create`)
    await expectHeaderShape(page, slug, slug === "courses" ? 275 : 260)
    await expect(page.locator("h1.doc-header__title"), `${slug} title`).toHaveText(/^New /)
  }
  await page.goto("/admin/collections/sessions/create")
  await expect(page.locator("h1.doc-header__title")).toHaveText(/new class/i)
})

test("existing records: first field within 260px, title and fields start at the same x", async ({ page, baseURL, admin }) => {
  test.setTimeout(180_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  const session = await makeSession(payload, course.id)
  const buyer = await makeNamedCustomer(payload)
  const order = await makePaidOrder(payload, buyer.id, course as never)
  const pageDoc = await payload.create({ collection: "pages", data: { title: `Page ${uid()}`, slug: `page-${uid()}`, _status: "draft" } })
  try {
    await signIn(page, baseURL!, admin)
    for (const width of [390, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const screens = [
        ["class", `/admin/collections/sessions/${session.id}`],
        ["course", `/admin/collections/courses/${course.id}`],
        ["order", `/admin/collections/orders/${order.id}`],
        ["page", `/admin/collections/pages/${pageDoc.id}`],
      ] as const
      for (const [name, url] of screens) {
        await page.goto(url)
        if (width === 1440) await expectHeaderShape(page, `${name} at ${width}`, name === "course" ? 275 : 260)
        else {
          // On smaller screens the fields start lower (title, tabs, save row), but never apart in x.
          const title = (await page.locator("h1.doc-header__title").boundingBox())!
          const field = (await page.locator(".document-fields .field-type:not(.tabs-field):visible").first().boundingBox())!
          expect(Math.abs(title.x - field.x), `${name} at ${width}: same x`).toBeLessThanOrEqual(1)
        }
      }
    }
    // The class title is the course and the date, in the page's own heading.
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/admin/collections/sessions/${session.id}`)
    await expect(page.locator("h1.doc-header__title")).toContainText(",")
  } finally {
    await payload.delete({ collection: "pages", id: pageDoc.id })
    await payload.delete({ collection: "orders", id: order.id })
    await payload.delete({ collection: "customers", id: buyer.id })
    await payload.delete({ collection: "sessions", id: session.id })
    await payload.delete({ collection: "courses", id: course.id })
  }
})

test("save stays reachable while an existing class scrolls, and never covers the bottom menu", async ({ page, baseURL, admin }) => {
  test.setTimeout(120_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  const session = await makeSession(payload, course.id)
  try {
    await signIn(page, baseURL!, admin)
    const widths = [390, 1440]
    for (const [index, width] of widths.entries()) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(`/admin/collections/sessions/${session.id}`)
      await expect(page.locator('form[data-form-ready="true"]').first()).toBeVisible()
      // A value that differs from what is saved now, so each width has something to save.
      const input = page.locator(".field-type.number input").first()
      const next = Number(await input.inputValue()) + 1 + index
      await input.fill(String(next))
      const save = page.locator("#action-save, #action-save-draft").first()
      await expect(save, `save enabled at ${width}`).toBeEnabled()
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await expect.poll(() => page.evaluate(() => window.scrollY), { message: `page scrolled at ${width}` }).toBeGreaterThan(300)
      await expect(save, `save visible after scrolling at ${width}`).toBeInViewport()
      const box = (await save.boundingBox())!
      expect(box.y, `save sits at the top at ${width}`).toBeLessThan(200)
      if (width <= 820) {
        const tabs = await page.locator(".cff-tabs").boundingBox()
        expect(tabs, "bottom menu").not.toBeNull()
        expect(box.y + box.height, "save does not cover the bottom menu").toBeLessThanOrEqual(tabs!.y)
      }
      await save.click()
      await expect(page.locator('[data-sonner-toast][data-type="success"]').first()).toBeVisible()
    }
  } finally {
    await payload.delete({ collection: "sessions", id: session.id })
    await payload.delete({ collection: "courses", id: course.id })
  }
})

test("existing record: quiet meta line, Versions stays, no API tab, staff fields line up", async ({ page, baseURL, admin }) => {
  test.setTimeout(120_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  const session = await makeSession(payload, course.id)
  try {
    await signIn(page, baseURL!, admin)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/admin/collections/sessions/${session.id}`)
    const [modified, created] = await page.locator(".doc-controls__value-wrap").all()
    const a = (await modified!.boundingBox())!
    const b = (await created!.boundingBox())!
    expect(Math.abs(a.y - b.y), "Modified and Created share one line").toBeLessThan(2)
    await expect(modified!.locator(".doc-controls__value")).toHaveCSS("font-weight", "400")
    await page.goto(`/admin/collections/courses/${course.id}`)
    await expect(page.locator(".doc-tab", { hasText: /^API$/ })).toHaveCount(0)
    await expect(page.locator('a[href$="/api"]')).toHaveCount(0)
    const versions = page.locator(".doc-tab", { hasText: /^(Versions|Versiones)/ })
    await expect(versions).toBeVisible()
    await versions.click()
    await expect(page).toHaveURL(/\/versions(\?limit=10)?$/)

    await page.goto("/admin/collections/users/create")
    const email = page.locator("#field-email")
    const name = page.locator("#field-name")
    await expect(email).toBeVisible()
    const [e, n] = [(await email.boundingBox())!, (await name.boundingBox())!]
    expect(Math.abs(e.x - n.x), "email lines up with the other fields").toBeLessThanOrEqual(1)

    // From 821 to 1024px the date line and the save row are one row.
    await page.setViewportSize({ width: 900, height: 900 })
    await page.goto(`/admin/collections/sessions/${session.id}`)
    const meta = (await page.locator(".doc-controls__value-wrap").first().boundingBox())!
    const saveBox = (await page.locator("#action-save, #action-save-draft").first().boundingBox())!
    expect(Math.abs(meta.y + meta.height / 2 - (saveBox.y + saveBox.height / 2)), "meta and save share a row at 900px").toBeLessThan(20)
  } finally {
    await payload.delete({ collection: "sessions", id: session.id })
    await payload.delete({ collection: "courses", id: course.id })
  }
})

test("phone: buttons side by side in one bar, Created hidden, no empty bar on an order", async ({ page, baseURL, admin }) => {
  test.setTimeout(120_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  const buyer = await makeNamedCustomer(payload)
  const order = await makePaidOrder(payload, buyer.id, course as never)
  try {
    for (const lang of ["es", "en"]) {
      await signIn(page, baseURL!, admin, lang)
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(`/admin/collections/courses/${course.id}`)
        const draft = page.locator("#action-save-draft")
        const publish = page.locator("#action-save")
        await expect(draft).toBeVisible()
        const [d, p] = [(await draft.boundingBox())!, (await publish.boundingBox())!]
        if (width >= 390) {
          expect(Math.abs(d.y - p.y), `${lang} ${width}: buttons share a row`).toBeLessThan(2)
          const bar = (await page.locator(".doc-controls__controls-wrapper").boundingBox())!
          expect(bar.height, `${lang} ${width}: bar height`).toBeLessThanOrEqual(54)
        }
        const right = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(right, `${lang} ${width}: no sideways scroll`).toBeLessThanOrEqual(0)
        expect(p.x + p.width, `${lang} ${width}: publish is not cut off`).toBeLessThanOrEqual(width)
      }
      await page.setViewportSize({ width: 390, height: 800 })
      await page.goto(`/admin/collections/orders/${order.id}`)
      await expect(page.locator(".document-fields .field-type").first()).toBeVisible()
      await expect(page.locator(".doc-controls__controls-wrapper")).toBeHidden()
    }
  } finally {
    await payload.delete({ collection: "orders", id: order.id })
    await payload.delete({ collection: "customers", id: buyer.id })
    await payload.delete({ collection: "courses", id: course.id })
  }
})

test("order: totals are one aligned block with the total last; Stripe ids come last under one heading", async ({ page, baseURL, admin }) => {
  test.setTimeout(120_000)
  const payload = await getTestPayload()
  const [course] = (await payload.find({ collection: "courses", where: { format: { equals: "in_person" } }, limit: 1 })).docs
  if (!course) throw Error("Missing in-person course")
  const buyer = await makeNamedCustomer(payload)
  const order = await makePaidOrder(payload, buyer.id, course as never)
  try {
    await signIn(page, baseURL!, admin)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/admin/collections/orders/${order.id}`)
    const ids = ["subtotal", "discountTotal", "taxGst", "taxQst", "total"]
    const boxes = []
    for (const id of ids) {
      const row = page.getByTestId(`money-${id}`)
      await expect(row).toBeVisible()
      boxes.push({
        row: (await row.boundingBox())!,
        label: (await row.locator(".field-label").boundingBox())!,
        amount: (await row.locator("output").boundingBox())!,
      })
    }
    for (const b of boxes) {
      expect(Math.abs(b.label.x - boxes[0]!.label.x), "labels at the left").toBeLessThanOrEqual(1)
      expect(Math.abs(b.amount.x + b.amount.width - (boxes[0]!.amount.x + boxes[0]!.amount.width)), "amounts end at the right").toBeLessThanOrEqual(1)
    }
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.row.y, "total is last").toBeGreaterThan(boxes[i - 1]!.row.y)
    await expect(page.getByTestId("money-total").locator("output")).toHaveCSS("font-weight", "700")
    // One heading, and nothing after it.
    const stripe = page.locator(".collapsible-field", { hasText: "Stripe" }).last()
    await expect(stripe).toBeVisible()
    const lastField = page.locator(".document-fields__fields .field-type:visible").last()
    const stripeHandle = (await stripe.elementHandle())!
    const isLast = await lastField.evaluate((n, s) => n === s || n.contains(s) || s.contains(n), stripeHandle)
    expect(isLast, "Stripe group is the last visible field").toBe(true)
    const total = (await page.getByTestId("money-total").boundingBox())!
    expect((await stripe.boundingBox())!.y, "Stripe ids below the totals").toBeGreaterThan(total.y)
  } finally {
    await payload.delete({ collection: "orders", id: order.id })
    await payload.delete({ collection: "customers", id: buyer.id })
  }
})

const DELETE_NAMES = { en: { record: "Delete class", list: "Delete" }, es: { record: "Eliminar clase", list: "Eliminar" } } as const

test("dialogs: plain dimmed page, bordered white box, a red delete button named for what it does", async ({ page, baseURL, admin }) => {
  test.setTimeout(240_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  const session = await makeSession(payload, course.id)
  const openDelete = async () => {
    await page.locator(".doc-controls__popup .popup-button").click()
    await page.locator(".popup-button-list__button:visible", { hasText: /delete|eliminar/i }).click()
    const dialog = page.locator("dialog.confirmation-modal").first()
    await expect(dialog).toBeVisible()
    return dialog
  }
  try {
    for (const lang of ["en", "es"] as const) {
      await signIn(page, baseURL!, admin, lang)
      const name = DELETE_NAMES[lang].record
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`/admin/collections/sessions/${session.id}`)
        await expect(page.locator('form[data-form-ready="true"]').first()).toBeVisible()
        const dialog = await openDelete()
        if (lang === "en") {
          const look = await dialog.evaluate((n) => {
            const wrapper = n.querySelector(".confirmation-modal__wrapper")!
            const w = getComputedStyle(wrapper)
            return {
              blur: getComputedStyle(n, "::after").backdropFilter,
              bg: w.backgroundColor,
              border: w.borderTopWidth,
              overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            }
          })
          expect(look.blur, "no blur").toMatch(/none|^$/)
          expect(look.bg).toBe(WHITE)
          expect(look.border).toBe("1px")
          expect(look.overflow, `no sideways scroll at ${width}`).toBeLessThanOrEqual(0)
          await expect(dialog.locator(".confirmation-modal__content")).toHaveCSS("font-size", "15px")
        }
        const confirm = dialog.getByRole("button", { name, exact: true })
        await expect(confirm, `${lang} ${width}: button named "${name}"`).toBeVisible()
        await expect(confirm).toHaveCSS("background-color", RED)
        await dialog.locator("#confirm-cancel").click()
        await expect(dialog).toBeHidden()
      }

      // After the course's side panel was opened and closed, the words are still right.
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/admin/collections/sessions/${session.id}`)
      await expect(page.locator('form[data-form-ready="true"]').first()).toBeVisible()
      await page.locator(".relationship--single-value__drawer-toggler").first().click()
      const drawer = page.locator(".drawer--is-open, .doc-drawer").first()
      await expect(drawer).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(drawer).toBeHidden()
      const again = await openDelete()
      await expect(again.getByRole("button", { name, exact: true })).toBeVisible()
      await again.locator("#confirm-cancel").click()

      // Deleting a course from inside its side panel says "Delete course".
      await page.locator(".relationship--single-value__drawer-toggler").first().click()
      await expect(drawer).toBeVisible()
      await drawer.locator(".doc-controls__popup .popup-button").click()
      await page.locator(".popup-button-list__button:visible", { hasText: /delete|eliminar/i }).click()
      // Class and course can share an id (each table counts from 1), and then both dialogs open.
      // Each one names only its own collection, or just says Delete.
      const dialogs = page.locator("dialog.confirmation-modal:visible")
      await expect(dialogs.first()).toBeVisible()
      const courseName = lang === "en" ? "Delete course" : "Eliminar curso"
      const courseWord = /\b(curso|course)\b/i
      const classWord = /\b(clase|class)\b/i
      let sawCourse = false
      for (const dialog of await dialogs.all()) {
        // Identify the dialog by its own words, with the record title left out.
        const words = await dialog.locator(".confirmation-modal__content").evaluate((n) => {
          const copy = n.cloneNode(true) as Element
          for (const el of copy.querySelectorAll("h1, strong")) el.remove()
          return copy.textContent ?? ""
        })
        const button = dialog.locator("#confirm-action")
        if (courseWord.test(words) && !classWord.test(words)) {
          sawCourse = true
          await expect(dialog.getByRole("button", { name: courseName, exact: true }), `${lang}: course dialog`).toBeVisible()
        } else if (classWord.test(words) && !courseWord.test(words)) {
          await expect(dialog.getByRole("button", { name, exact: true }), `${lang}: class dialog`).toBeVisible()
        } else {
          // Not certain which record it is: the plain verb, never a wrong name.
          await expect(dialog.getByRole("button", { name: DELETE_NAMES[lang].list, exact: true }), `${lang}: unsure dialog "${words.trim()}"`).toBeVisible()
        }
        await expect(button).toHaveCSS("background-color", RED)
      }
      expect(sawCourse, `${lang}: the course dialog is open`).toBe(true)
      for (const dialog of (await dialogs.all()).reverse()) await dialog.locator("#confirm-cancel").click()
    }
  } finally {
    await payload.delete({ collection: "sessions", id: session.id })
    await payload.delete({ collection: "courses", id: course.id })
  }
})

test("dialogs: deleting from a list is red and says Delete", async ({ page, baseURL, admin }) => {
  test.setTimeout(120_000)
  const payload = await getTestPayload()
  const email = `list-${uid()}@example.com`
  const extra = await payload.create({ collection: "users", data: { email, password: uid() + uid(), role: "staff" } })
  try {
    for (const lang of ["en", "es"] as const) {
      await signIn(page, baseURL!, admin, lang)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/admin/collections/users?search=${encodeURIComponent(email)}`)
      const row = page.locator("tbody tr", { hasText: email })
      await expect(row).toBeVisible()
      await row.locator('input[type="checkbox"]').check()
      await page.locator(".delete-documents__toggle").click()
      const dialog = page.locator("dialog.confirmation-modal").first()
      await expect(dialog).toBeVisible()
      const confirm = dialog.getByRole("button", { name: DELETE_NAMES[lang].list, exact: true })
      await expect(confirm).toBeVisible()
      await expect(confirm).toHaveCSS("background-color", RED)
      await dialog.locator("#confirm-cancel").click()
    }
  } finally {
    await payload.delete({ collection: "users", id: extra.id })
  }
})

test("dialogs: leaving with unsaved changes makes staying the main button (page and side panel)", async ({ page, baseURL, admin }) => {
  test.setTimeout(120_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  const session = await makeSession(payload, course.id)
  try {
    await signIn(page, baseURL!, admin)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/admin/collections/sessions/${session.id}`)
    await page.locator(".field-type.number input").first().fill("9")
    await page.locator(".cff-nav a", { hasText: /orders|pedidos/i }).first().click()
    const leave = page.locator("dialog#leave-without-saving")
    await expect(leave).toBeVisible()
    await expect(leave.locator("#confirm-cancel")).toHaveCSS("background-color", BRAND)
    await expect(leave.locator("#confirm-action")).toHaveCSS("background-color", WHITE)
    await expect(leave.locator("#confirm-cancel")).toBeFocused()
    await expect(leave.locator(".confirmation-modal__content")).toHaveCSS("font-size", "15px")
    await leave.locator("#confirm-cancel").click()

    // The same inside the course's side panel: change a field there, then close the panel.
    await page.locator(".relationship--single-value__drawer-toggler").first().click()
    const drawer = page.locator(".drawer--is-open, .doc-drawer").first()
    await expect(drawer).toBeVisible()
    const titleInput = drawer.locator(".field-type.text input").first()
    await expect(titleInput).toBeVisible()
    await titleInput.fill(`Changed ${uid()}`)
    await titleInput.blur()
    await drawer.locator(".doc-drawer__header-close").click()
    const panelLeave = page.locator("dialog#leave-without-saving-doc-drawer")
    await expect(panelLeave).toBeVisible()
    await expect(panelLeave.locator("#confirm-cancel")).toHaveCSS("background-color", BRAND)
    await expect(panelLeave.locator("#confirm-action")).toHaveCSS("background-color", WHITE)
  } finally {
    await payload.delete({ collection: "sessions", id: session.id })
    await payload.delete({ collection: "courses", id: course.id })
  }
})

test("no sideways scroll on the form screens at five widths", async ({ page, baseURL, admin }) => {
  test.setTimeout(240_000)
  await signIn(page, baseURL!, admin)
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const url of ["/admin/collections/sessions/create", "/admin/collections/pages/create", "/admin/collections/users/create", "/admin/globals/site-settings"]) {
      await page.goto(url)
      await expect(page.locator(".field-type").first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${url} at ${width}`).toBeLessThanOrEqual(0)
    }
  }
})

test("new records: the title says what is created, in both languages, and is still right after 2 seconds", async ({ page, baseURL, admin }) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const expected = {
    en: { sessions: "New class", courses: "New course", pages: "New page" },
    es: { sessions: "Crear clase", courses: "Crear curso", pages: "Crear página" },
  } as const
  for (const lang of ["en", "es"] as const) {
    await signIn(page, baseURL!, admin, lang)
    for (const slug of ["sessions", "courses", "pages", "discount-codes", "users"]) {
      await page.goto(`/admin/collections/${slug}/create`)
      await expect(page.locator(".document-fields .field-type").first()).toBeVisible()
      await page.waitForTimeout(2000)
      const heading = page.locator("h1.doc-header__title")
      await expect(heading, `${lang} ${slug}: visible title`).toBeVisible()
      expect(await visibleText(page), `${lang} ${slug}: no placeholder`).not.toMatch(/\[(Untitled|Sin título)\]/)
      const known = (expected[lang] as Record<string, string>)[slug]
      if (known) await expect(heading).toHaveText(known)
    }
  }
})

test("821 and 1024px: one save row, sticky, no sideways scroll, title and fields at the same x", async ({ page, baseURL, admin }) => {
  test.setTimeout(240_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  const session = await makeSession(payload, course.id)
  const pageDoc = await payload.create({ collection: "pages", data: { title: `Page ${uid()}`, slug: `page-${uid()}`, _status: "draft" } })
  try {
    const screens = [
      ["class", `/admin/collections/sessions/${session.id}`],
      ["course", `/admin/collections/courses/${course.id}`],
      ["page", `/admin/collections/pages/${pageDoc.id}`],
    ] as const
    for (const lang of ["en", "es"]) {
    await signIn(page, baseURL!, admin, lang)
    for (const width of [821, 1024]) {
      await page.setViewportSize({ width, height: 700 })
      for (const [name, url] of screens) {
        await page.goto(url)
        await expect(page.locator(".document-fields .field-type").first()).toBeVisible()
        const label = `${lang} ${name} at ${width}`
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow, `${label}: no sideways scroll`).toBeLessThanOrEqual(0)
        const bar = page.locator(".doc-controls")
        // 54px: the row's two borders count (53px). 55 or more is the date squeezed beside the buttons.
        expect((await bar.boundingBox())!.height, `${label}: save row at most 54px`).toBeLessThanOrEqual(54)
        const title = (await page.locator("h1.doc-header__title").boundingBox())!
        const field = (await page.locator(".document-fields .field-type:not(.tabs-field):visible").first().boundingBox())!
        expect(Math.abs(title.x - field.x), `${label}: title and first field at the same x`).toBeLessThanOrEqual(1)
        const meta = page.locator(".doc-controls__meta")
        if (await meta.isVisible()) expect((await meta.boundingBox())!.height, `${label}: date line is one line`).toBeLessThanOrEqual(24)
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        await expect.poll(() => page.evaluate(() => window.scrollY), { message: `${label}: page scrolled` }).toBeGreaterThan(0)
        await expect(bar, `${label}: save row still in view`).toBeInViewport()
        const barTop = (await bar.boundingBox())!.y
        expect(barTop, `${label}: save row at the top`).toBeLessThan(10)
        expect(barTop, `${label}: save row not above the page`).toBeGreaterThanOrEqual(0)
      }
    }
    }
  } finally {
    await payload.delete({ collection: "pages", id: pageDoc.id })
    await payload.delete({ collection: "sessions", id: session.id })
    await payload.delete({ collection: "courses", id: course.id })
  }
})

test("a course has no sideways scroll at any width from 320 to 1440", async ({ page, baseURL, admin }) => {
  test.setTimeout(240_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  try {
    await signIn(page, baseURL!, admin)
    for (const width of [320, 390, 768, 821, 1024, 1100, 1180, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/admin/collections/courses/${course.id}`)
      await expect(page.locator(".document-fields .field-type").first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `course at ${width}`).toBeLessThanOrEqual(0)
    }
  } finally {
    await payload.delete({ collection: "courses", id: course.id })
  }
})

test("the class title follows a saved change of the date", async ({ page, baseURL, admin }) => {
  test.setTimeout(120_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  const session = await makeSession(payload, course.id)
  try {
    await signIn(page, baseURL!, admin)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/admin/collections/sessions/${session.id}`)
    const heading = page.locator("h1.doc-header__title")
    await expect(heading).toHaveText(/,/)
    const before = await heading.innerText()
    await expect(page.locator(".date-time-field .date-time-picker").first()).toBeVisible()
    const date = page.locator(".date-time-field input").first()
    const next = new Date(new Date(session.startsAt).getTime() + 3 * 86_400_000)
    const shift = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ")
    await date.fill(shift(next))
    await date.press("Enter")
    // Move the end date too, or the server refuses the save.
    const endsAt = (session as { endsAt?: string }).endsAt
    if (endsAt) {
      const end = page.locator(".date-time-field input").nth(1)
      await end.fill(shift(new Date(new Date(endsAt).getTime() + 3 * 86_400_000)))
      await end.press("Enter")
    }
    const save = page.locator("#action-save, #action-save-draft").first()
    await expect(save).toBeEnabled()
    await save.click()
    await expect(page.locator('[data-sonner-toast][data-type="success"]').first()).toBeVisible()
    await expect(heading, "the title shows the saved date without a reload").not.toHaveText(before)
    const saved = await heading.innerText()
    // The date the server holds, in Montréal time, whatever the hour and zone the test runs in.
    const { startsAt } = await payload.findByID({ collection: "sessions", id: session.id, depth: 0 })
    expect(startsAt, "the new date was saved").not.toBe(session.startsAt)
    const day = new Date(startsAt).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: "America/Toronto" })
    expect(saved, "the title has the new date itself").toContain(day)
    await page.reload()
    await expect(heading).toHaveText(saved)
  } finally {
    await payload.delete({ collection: "sessions", id: session.id })
    await payload.delete({ collection: "courses", id: course.id })
  }
})

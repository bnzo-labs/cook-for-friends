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
  await page.locator("#field-email").fill(admin.email)
  await page.locator("#field-password").fill(admin.password)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)
}

const CREATE_SCREENS = ["sessions", "courses", "pages", "discount-codes", "users"]

test("the first field is visible within 260px at 1440, with one title and no placeholder title", async ({ page, baseURL, admin }) => {
  test.setTimeout(180_000)
  await signIn(page, baseURL!, admin)
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const slug of CREATE_SCREENS) {
    await page.goto(`/admin/collections/${slug}/create`)
    const first = page.locator(".document-fields .field-type").first()
    await expect(first, `${slug} first field`).toBeVisible()
    const top = (await first.boundingBox())!.y
    expect(top, `${slug}: first field top`).toBeLessThan(260)
    // A new record says what is being created, and never "[Untitled]".
    await expect(page.locator(".doc-header__title")).toBeHidden()
    await expect(page.locator("body")).not.toContainText(/\[(Untitled|Sin título)\]/)
    const title = page.locator(".doc-controls__list-item > .doc-controls__value").first()
    await expect(title, `${slug} title`).toHaveText(/^(New|Create) /i)
  }
  await page.goto("/admin/collections/sessions/create")
  await expect(page.locator(".doc-controls__list-item > .doc-controls__value").first()).toHaveText(/new class/i)
})

test("save stays reachable while scrolling a long form, and never covers the bottom menu", async ({ page, baseURL, admin }) => {
  test.setTimeout(120_000)
  await signIn(page, baseURL!, admin)
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto("/admin/collections/pages/create")
    const save = page.locator("#action-save, #action-save-draft").first()
    await expect(save).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(save, `save visible after scrolling at ${width}`).toBeInViewport()
    const box = (await save.boundingBox())!
    expect(box.y, `save sits at the top at ${width}`).toBeLessThan(200)
    if (width <= 820) {
      const tabs = await page.locator(".cff-tabs").boundingBox()
      expect(tabs, "bottom menu").not.toBeNull()
      expect(box.y + box.height, "save does not cover the bottom menu").toBeLessThanOrEqual(tabs!.y)
    }
  }
})

test("existing record: one quiet meta line, no API tab, staff fields line up", async ({ page, baseURL, admin }) => {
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
    await expect(page.locator(".doc-tab", { hasText: /^API$/ })).toBeHidden()
    await expect(page.locator('a[href$="/api"]')).toBeHidden()

    await page.goto("/admin/collections/users/create")
    const email = page.locator("#field-email")
    const name = page.locator("#field-name")
    await expect(email).toBeVisible()
    const [e, n] = [(await email.boundingBox())!, (await name.boundingBox())!]
    expect(Math.abs(e.x - n.x), "email lines up with the other fields").toBeLessThanOrEqual(1)
  } finally {
    await payload.delete({ collection: "sessions", id: session.id })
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
    const last = await page.locator(".document-fields__fields > *").last().evaluate((n) => n.className)
    expect(last).toContain("collapsible-field")
    const total = (await page.getByTestId("money-total").boundingBox())!
    expect((await stripe.boundingBox())!.y, "Stripe ids below the totals").toBeGreaterThan(total.y)
  } finally {
    await payload.delete({ collection: "orders", id: order.id })
    await payload.delete({ collection: "customers", id: buyer.id })
  }
})

test("dialogs: plain dimmed page, bordered white box, a red delete button that says what it does, stay is the main button", async ({ page, baseURL, admin }) => {
  test.setTimeout(120_000)
  const payload = await getTestPayload()
  const course = await makeCourse(payload, "in_person")
  const session = await makeSession(payload, course.id)
  try {
    await signIn(page, baseURL!, admin)
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/admin/collections/sessions/${session.id}`)
      await expect(page.locator('form[data-form-ready="true"]').first()).toBeVisible()
      await page.locator(".doc-controls__popup .popup-button").click()
      await page.locator("#action-delete, .popup-button-list__button", { hasText: /delete/i }).first().click()
      const dialog = page.locator(".confirmation-modal").first()
      await expect(dialog).toBeVisible()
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
      const confirm = dialog.locator("#confirm-action")
      await expect(confirm).toHaveCSS("background-color", RED)
      const words = await confirm.locator(".btn__label").evaluate((n) => getComputedStyle(n, "::after").content)
      expect(words).toMatch(/delete class/i)
      await dialog.locator("#confirm-cancel").click()
      await expect(dialog).toBeHidden()
    }

    // Leaving with unsaved changes: staying is the main style.
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/admin/collections/sessions/${session.id}`)
    await page.locator(".field-type.number input").first().fill("9")
    await page.locator(".cff-nav a", { hasText: /orders|pedidos/i }).first().click()
    const leave = page.locator(".modal--slug-leave-without-saving")
    await expect(leave).toBeVisible()
    await expect(leave.locator("#confirm-cancel")).toHaveCSS("background-color", BRAND)
    await expect(leave.locator("#confirm-action")).toHaveCSS("background-color", WHITE)
    await expect(leave.locator("#confirm-cancel")).toBeFocused()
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

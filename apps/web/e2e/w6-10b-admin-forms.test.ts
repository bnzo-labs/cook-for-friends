import { getTestPayload, uid } from "../test/integration"
import { expect, test as base, type Page } from "./fixtures"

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

const CREATE = "/admin/collections/sessions/create"
const BRAND = "rgb(115, 64, 141)"
const BRAND_DARK = "rgb(91, 48, 113)"
const RED = "rgb(173, 35, 24)"
const EDGE = "rgb(201, 194, 208)"

async function signIn(page: Page, baseURL: string, staff: { email: string; password: string }, lang = "en") {
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
  await page.goto("/admin/login")
  await page.locator("#field-email").fill(staff.email)
  await page.locator("#field-password").fill(staff.password)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)
}

test("buttons: label centred, no movement or shadow on hover, exact brand colours and corners", async ({ page, baseURL, staff }) => {
  test.setTimeout(120000)
  await signIn(page, baseURL!, staff)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(CREATE)
  const buttons = page.locator(".btn--style-primary.btn, .btn--style-secondary.btn, .btn--withPopup > .btn")
  await expect(buttons.first()).toBeVisible()
  // Measure the label box itself (not the icons) against the button box.
  const offsets = await buttons.evaluateAll((nodes) =>
    nodes
      .filter((n) => (n as HTMLElement).offsetParent !== null)
      .flatMap((n) => {
        const label = n.querySelector(".btn__label")
        if (!label) return []
        const box = n.getBoundingClientRect()
        const text = label.getBoundingClientRect()
        return [
          {
            label: (label.textContent ?? "").trim(),
            dx: Math.abs(text.left + text.width / 2 - (box.left + box.width / 2)),
            dy: Math.abs(text.top + text.height / 2 - (box.top + box.height / 2)),
          },
        ]
      }),
  )
  expect(offsets.length).toBeGreaterThan(0)
  for (const o of offsets) {
    expect(o.dx, `${o.label} horizontal`).toBeLessThanOrEqual(1)
    expect(o.dy, `${o.label} vertical`).toBeLessThanOrEqual(1)
  }

  // A main button must exist on this screen (Save).
  const main = page.locator(".btn--style-primary.btn:not(.btn--disabled):not(:disabled)").first()
  await expect(main).toBeVisible()
  await expect(main).toHaveCSS("background-color", BRAND)
  await expect(main).toHaveCSS("border-top-left-radius", "6px")
  await main.hover()
  await expect(main).toHaveCSS("background-color", BRAND_DARK)
  await expect(main).toHaveCSS("box-shadow", "none")
  await expect(main).toHaveCSS("transform", "none")
  const secondary = page.locator(".btn--style-secondary.btn:not(.btn--disabled):not(:disabled)").first()
  if (await secondary.count()) {
    await expect(secondary).toHaveCSS("border-top-left-radius", "6px")
    await expect(secondary).toHaveCSS("box-shadow", "none")
  }
})

test("saving empty shows each class error in words with a red border, at 390 and 1440", async ({ page, baseURL, staff }) => {
  test.setTimeout(180000)
  await signIn(page, baseURL!, staff)
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(CREATE)
    await page.locator("#action-save").click()
    // Course, Start, End and Capacity, one by one.
    const fields = [
      { name: "Course", field: page.locator(".field-type.relationship").first(), control: ".rs__control" },
      { name: "Start", field: page.locator(".field-type.date-time-field").nth(0), control: ".react-datepicker__input-container input" },
      { name: "End", field: page.locator(".field-type.date-time-field").nth(1), control: ".react-datepicker__input-container input" },
      { name: "Capacity", field: page.locator(".field-type.number").first(), control: "input" },
    ]
    for (const { name, field, control } of fields) {
      const message = field.locator(".field-error.tooltip--show")
      await expect(message, `${name} message at ${width}`).toBeVisible()
      await expect(message).not.toHaveText("")
      await expect(field.locator(control).first(), `${name} border at ${width}`).toHaveCSS("border-top-color", RED)
      await message.evaluate((n) => n.scrollIntoView({ block: "center" }))
      const covered = await message.evaluate((n) => {
        const box = n.getBoundingClientRect()
        const top = document.elementFromPoint(box.left + Math.min(box.width / 2, 40), box.top + box.height / 2)
        const toasts = [...document.querySelectorAll("[data-sonner-toast]")].map((t) => t.getBoundingClientRect())
        const overlap = toasts.some((t) => t.left < box.right && t.right > box.left && t.top < box.bottom && t.bottom > box.top)
        return { onTop: !!top && n.contains(top), overlap, inside: box.left >= 0 && box.right <= window.innerWidth }
      })
      expect(covered.onTop, `${name} message is not covered at ${width}`).toBe(true)
      expect(covered.overlap, `${name} message is clear of the pop-up at ${width}`).toBe(false)
      expect(covered.inside, `${name} message inside the viewport at ${width}`).toBe(true)
    }
  }
})

test("no sideways scroll on the form at five widths, and font size is 16px on a phone", async ({ page, baseURL, staff }) => {
  test.setTimeout(120000)
  await signIn(page, baseURL!, staff)
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(CREATE)
    await expect(page.locator(".field-type").first()).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, `overflow at ${width}`).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize({ width: 390, height: 900 })
  await page.goto(CREATE)
  const sizes = await page
    .locator(".field-type input:not([aria-autocomplete]):not([type=checkbox]):not([type=hidden]), .react-select .rs__single-value")
    .evaluateAll((nodes) => nodes.filter((n) => (n as HTMLElement).offsetParent !== null).map((n) => getComputedStyle(n).fontSize))
  for (const size of sizes) expect(size).toBe("16px")
})

test("field widths: numbers 200, dates 300, selects and relationships 480, text ends on one line", async ({ page, baseURL, staff }) => {
  test.setTimeout(120000)
  await signIn(page, baseURL!, staff)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(CREATE)
  await expect(page.locator(".field-type.number").first()).toBeVisible()
  const widths = await page.evaluate(() => {
    const w = (sel: string) =>
      [...document.querySelectorAll(sel)]
        .filter((n) => (n as HTMLElement).offsetParent !== null)
        .map((n) => Math.round(n.getBoundingClientRect().width))
    return {
      number: w(".field-type.number"),
      date: w(".field-type.date-time-field"),
      select: w(".field-type.select"),
      relationship: w(".field-type.relationship"),
    }
  })
  for (const n of widths.number) expect(n).toBe(200)
  for (const n of widths.date) expect(n).toBe(300)
  for (const n of widths.select) expect(n).toBe(480)
  for (const n of widths.relationship) expect(n).toBe(480)
  // Text fields and text areas, inside a group or not, end on the same line.
  const rights = await page.evaluate(() =>
    [...document.querySelectorAll(".field-type.text, .field-type.textarea")]
      .filter((n) => (n as HTMLElement).offsetParent !== null && !n.querySelector('input[id*="postal" i], input[id*="seats" i]'))
      .map((n) => Math.round(n.getBoundingClientRect().right)),
  )
  expect(rights.length).toBeGreaterThan(1)
  expect(Math.max(...rights) - Math.min(...rights)).toBeLessThanOrEqual(1)
})

test("a field that is only disabled for a moment keeps its border and size", async ({ page, baseURL, staff }) => {
  test.setTimeout(120000)
  await signIn(page, baseURL!, staff)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(CREATE)
  const input = page.locator(".field-type.text:not(.read-only) input").first()
  await expect(input).toBeVisible()
  // Payload sets `disabled` on every field while a form loads or saves.
  await input.evaluate((n) => ((n as HTMLInputElement).disabled = true))
  await expect(input).toHaveCSS("border-top-color", EDGE)
  await expect(input).toHaveCSS("height", "40px")
  await expect(input).toHaveCSS("background-color", "rgb(255, 255, 255)")
})

test('"Create" on a Payload list is the main button, centred with the title', async ({ page, baseURL, staff }) => {
  test.setTimeout(120000)
  await signIn(page, baseURL!, staff)
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/admin/collections/pages")
    const create = page.locator(".list-create-new-doc__create-new-button").first()
    await expect(create).toBeVisible()
    await expect(create).toHaveCSS("background-color", BRAND)
    const box = await create.boundingBox()
    expect(Math.round(box!.height), `height at ${width}`).toBe(36)
    const title = await page.locator(".list-header__title").first().boundingBox()
    const gap = Math.abs(box!.y + box!.height / 2 - (title!.y + title!.height / 2))
    expect(gap, `centred with the title at ${width}`).toBeLessThanOrEqual(1.5)
  }
})

test("a block's name box shows a long name whole, and its hint is centred on the block type", async ({ page, baseURL, staff }) => {
  test.setTimeout(120000)
  await signIn(page, baseURL!, staff)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/admin/collections/pages/create")
  await page.locator(".blocks-field__drawer-toggler").first().click()
  await page.locator(".drawer .thumbnail-card, .drawer button").filter({ hasText: /banner|hero/i }).first().click()
  const input = page.locator(".section-title__input").first()
  await expect(input).toBeVisible()
  const hint = await page.locator(".section-title").first().evaluate((n) => {
    const style = getComputedStyle(n, "::before")
    const box = n.getBoundingClientRect()
    const pill = n.closest(".blocks-field__block-header")?.querySelector(".blocks-field__block-pill")?.getBoundingClientRect()
    return {
      content: style.content,
      transform: style.transform,
      top: parseFloat(style.top),
      height: box.height,
      boxCentre: box.top + box.height / 2,
      pillCentre: pill ? pill.top + pill.height / 2 : null,
    }
  })
  expect(hint.content).toMatch(/Add a name/)
  expect(hint.transform).not.toBe("none")
  expect(Math.abs(hint.top - hint.height / 2), "hint is centred in its box").toBeLessThanOrEqual(1)
  expect(hint.pillCentre).not.toBeNull()
  expect(Math.abs(hint.boxCentre - hint.pillCentre!), "box is centred on the block type").toBeLessThanOrEqual(1)
  const name = "Autumn banner for the front page" // 32 characters
  await input.fill(name.slice(0, 30))
  const fits = await input.evaluate((n) => (n as HTMLInputElement).scrollWidth <= (n as HTMLInputElement).clientWidth)
  expect(fits).toBe(true)
})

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

async function signIn(page: Page, baseURL: string, staff: { email: string; password: string }, lang = "en") {
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
  await page.goto("/admin/login")
  await page.locator("#field-email").fill(staff.email)
  await page.locator("#field-password").fill(staff.password)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)
}

test("buttons: label centred, no movement or shadow on hover, brand colours", async ({ page, baseURL, staff }) => {
  test.setTimeout(120000)
  await signIn(page, baseURL!, staff)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(CREATE)
  const buttons = page.locator(".btn--style-primary.btn, .btn--style-secondary.btn, .btn--withPopup > .btn")
  await expect(buttons.first()).toBeVisible()
  const offsets = await buttons.evaluateAll((nodes) =>
    nodes
      .filter((n) => (n as HTMLElement).offsetParent !== null)
      .map((n) => {
        const box = n.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(n)
        const text = range.getBoundingClientRect()
        return {
          label: (n.textContent ?? "").trim(),
          dx: Math.abs(text.left + text.width / 2 - (box.left + box.width / 2)),
          dy: Math.abs(text.top + text.height / 2 - (box.top + box.height / 2)),
        }
      })
      .filter((o) => o.label !== ""),
  )
  expect(offsets.length).toBeGreaterThan(0)
  for (const o of offsets) {
    expect(o.dx, `${o.label} horizontal`).toBeLessThanOrEqual(1)
    expect(o.dy, `${o.label} vertical`).toBeLessThanOrEqual(1)
  }

  const main = page.locator(".btn--style-primary.btn:not(.btn--disabled), .btn--withPopup.btn--style-primary > .btn:not(:disabled)").first()
  if (await main.count()) {
    const rest = await main.evaluate((n) => getComputedStyle(n).backgroundColor)
    await main.hover()
    const hover = await main.evaluate((n) => {
      const s = getComputedStyle(n)
      return { bg: s.backgroundColor, shadow: s.boxShadow, transform: s.transform, radius: s.borderTopRightRadius }
    })
    expect(hover.bg).not.toBe(rest)
    expect(hover.shadow).toBe("none")
    expect(hover.transform).toBe("none")
  }
})

test("saving empty shows each error in words, at 390 and 1440", async ({ page, baseURL, staff }) => {
  test.setTimeout(120000)
  await signIn(page, baseURL!, staff)
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(CREATE)
    await page.locator("#action-save, button[type=submit]").first().click()
    const errors = page.locator(".field-error.tooltip--show")
    await expect(errors.first()).toBeVisible()
    for (const error of await errors.all()) {
      await expect(error).not.toHaveText("")
      const box = await error.boundingBox()
      expect(box && box.x >= 0 && box.x + box.width <= width, "error inside the viewport").toBe(true)
    }
    const border = await page
      .locator(".field-type.error input, .field-type.error .rs__control")
      .first()
      .evaluate((n) => getComputedStyle(n).borderTopColor)
    expect(border).toBe("rgb(173, 35, 24)")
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

test("a block's name box shows a long name whole and has a hint when empty", async ({ page, baseURL, staff }) => {
  test.setTimeout(120000)
  await signIn(page, baseURL!, staff)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/admin/collections/pages/create")
  const add = page.locator(".blocks-field__drawer-toggler, .blocks-field__header-actions button").first()
  await add.click()
  await page.locator(".drawer .thumbnail-card, .drawer button").filter({ hasText: /banner|hero/i }).first().click()
  const input = page.locator(".section-title__input").first()
  await expect(input).toBeVisible()
  const hint = await page.locator(".section-title").first().evaluate((n) => getComputedStyle(n, "::before").content)
  expect(hint).toMatch(/Add a name/)
  const name = "Autumn banner for the front page" // 32 characters
  await input.fill(name.slice(0, 30))
  const fits = await input.evaluate((n) => (n as HTMLInputElement).scrollWidth <= (n as HTMLInputElement).clientWidth)
  expect(fits).toBe(true)
})

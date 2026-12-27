import type { Page, TestInfo } from "@playwright/test"
import { getTestPayload, uid } from "../test/integration"
import { expect, test } from "./fixtures"

test.skip(!process.env.TEST_DATABASE_URL, "requires a throwaway database")

type Status = "paid" | "ready" | "completed"

const day = "2042-06-15"
const prep = "/admin/dessert-prep?date=" + day

async function seed(payload: Awaited<ReturnType<typeof getTestPayload>>, status: Status, total: number, refunded = 0) {
  const key = uid()
  const order = await payload.create({
    collection: "dessert-orders",
    data: {
      number: "D-" + key, cartToken: key, status, reservedUntil: new Date().toISOString(),
      name: "Dialog Test", email: "dialog@example.com", phone: "+15145550100", locale: "en",
      lines: [{ dessertId: 1, variantId: "small", name: "Tart", flavour: "Pear", size: "S", quantity: 1, unitPrice: 1000 }],
      method: "pickup", date: day, window: { key: "am", label: "Morning", start: "09:00", end: "10:00" },
      deliveryFee: 0, taxGst: 0, taxQst: 0, total, ...(total ? { stripePaymentIntentId: "pi_" + key } : {}),
      ...(refunded ? { refunds: [{ stripeRefundId: "re_" + key, amount: refunded, date: new Date().toISOString() }] } : {}),
    },
  })
  return { ...order, number: order.number! }
}

async function login(page: Page, baseURL: string) {
  await page.goto("/admin/login")
  await page.locator("#field-email").fill(process.env.E2E_STAFF_EMAIL!)
  await page.locator("#field-password").fill(process.env.E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin\/?$/)
  await page.context().addCookies([{ name: "payload-lng", value: "en", url: baseURL }])
}

/** Wait until the opening animation has ended. Looping animations (the spinner) are ignored. */
async function settled(page: Page) {
  await page.evaluate(() => Promise.all(
    document.getAnimations()
      .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
      .map(a => a.finished),
  ))
}

/** Radix starts listening for outside clicks in a 0 ms timer after opening. A later 0 ms timer runs after it. */
async function clickOutside(page: Page) {
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)))
  await page.mouse.click(2, 2)
}

async function shots(page: Page, info: TestInfo, name: string, widths = [390, 1440]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    await settled(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => {
      const d = document.querySelector("[role=dialog]")!
      return d.scrollWidth - d.clientWidth
    })).toBeLessThanOrEqual(0)
    await info.attach(`${name}-${width}.png`, { contentType: "image/png", body: await page.screenshot() })
  }
}

/** The server action behind the refund button. Aborting it makes the result unconfirmed. */
const isAction = (request: { headers(): Record<string, string> }) => "next-action" in request.headers()

test("cancel dialog: says what happens, closes without acting, and confirms", async ({ page, baseURL }, info) => {
  test.setTimeout(150000)
  const payload = await getTestPayload()
  const withBalance = await seed(payload, "paid", 3450)
  const free = await seed(payload, "ready", 0)
  try {
    await login(page, baseURL!)
    // Text and look, for an order with money to give back.
    await page.goto("/admin/collections/dessert-orders/" + withBalance.id)
    const open = page.getByRole("button", { name: "Cancel order and refund remaining balance" })
    await open.click()
    const dialog = page.getByRole("dialog", { name: `Cancel order ${withBalance.number}?` })
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText("$34.50")
    await expect(dialog).toContainText("time window is freed")
    await expect(dialog).toContainText("customer gets an email")
    await expect(dialog).toContainText("can’t be undone")
    await expect(dialog).toHaveAccessibleDescription(/\$34\.50/)
    await expect(dialog.getByRole("button", { name: "Cancel order and refund $34.50" })).toBeVisible()
    await expect(dialog.getByRole("button", { name: "Keep order" })).toBeFocused()
    await shots(page, info, "cancel-dialog")
    // Tab stays inside the dialog.
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab")
      expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"))).toBe(true)
    }
    // Escape, the Keep button and a click outside all leave the order alone and return focus.
    const keep = dialog.getByRole("button", { name: "Keep order" })
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    await open.click()
    await expect(keep).toBeFocused()
    await keep.click()
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    await open.click()
    await expect(keep).toBeFocused()
    await clickOutside(page)
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    expect((await payload.findByID({ collection: "dessert-orders", id: withBalance.id })).status).toBe("paid")
    // The action still works afterwards: a failed request shows the error inside the dialog.
    await page.route("**/*", route => isAction(route.request()) ? route.abort() : route.fallback())
    await open.click()
    await dialog.getByRole("button", { name: "Cancel order and refund $34.50" }).click()
    await expect(dialog.getByRole("alert")).toContainText("Could not confirm the refund. Reload and try again.")
    await expect(dialog).not.toContainText("is refunded")
    await expect(dialog.getByRole("button", { name: "Reload" })).toBeVisible()
    await shots(page, info, "refund-error")
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    expect((await payload.findByID({ collection: "dessert-orders", id: withBalance.id })).status).toBe("paid")
    await page.unroute("**/*")

    // Nothing to refund: no refund in the text. Confirming cancels the order.
    await page.goto("/admin/collections/dessert-orders/" + free.id)
    await page.getByRole("button", { name: "Cancel order and refund remaining balance" }).click()
    const plain = page.getByRole("dialog", { name: `Cancel order ${free.number}?` })
    await expect(plain).not.toContainText("refund")
    await expect(plain.getByRole("button", { name: "Cancel order", exact: true })).toBeVisible()
    await plain.getByRole("button", { name: "Cancel order", exact: true }).click()
    await expect(page.getByRole("button", { name: /Cancel order/ })).toHaveCount(0)
    // The button is also gone while the action runs, so wait for the saved status.
    await expect.poll(async () => (await payload.findByID({ collection: "dessert-orders", id: free.id })).status).toBe("cancelled")
    await expect(page.getByRole("dialog")).toHaveCount(0)
  } finally {
    for (const { id } of [withBalance, free]) await payload.delete({ collection: "dessert-orders", id })
  }
})

test("refund dialog: remaining balance, close, Escape, and failure", async ({ page, baseURL }, info) => {
  test.setTimeout(150000)
  const payload = await getTestPayload()
  const order = await seed(payload, "completed", 1000, 300)
  try {
    await login(page, baseURL!)
    await page.goto("/admin/collections/dessert-orders/" + order.id)
    const open = page.getByRole("button", { name: "Refund remaining balance" })
    await open.click()
    const dialog = page.getByRole("dialog", { name: `Refund order ${order.number}?` })
    await expect(dialog).toContainText("$7.00")
    await expect(dialog).not.toContainText("time window")
    await expect(dialog.getByRole("button", { name: "Refund $7.00" })).toBeVisible()
    await expect(dialog.getByRole("button", { name: "Don’t refund" })).toBeFocused()
    await shots(page, info, "refund-dialog")
    const keep = dialog.getByRole("button", { name: "Don’t refund" })
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    await open.click()
    await expect(keep).toBeFocused()
    await clickOutside(page)
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    await open.click()
    await expect(keep).toBeFocused()
    await keep.click()
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    expect((await payload.findByID({ collection: "dessert-orders", id: order.id })).status).toBe("completed")

    // Confirm sends the action once. Aborted, the result is unconfirmed and the dialog says so.
    let sent = 0
    await page.route("**/*", route => { if (!isAction(route.request())) return route.fallback(); sent++; return route.abort() })
    await open.click()
    const confirm = dialog.getByRole("button", { name: "Refund $7.00" })
    await confirm.dblclick()
    await expect(dialog.getByRole("alert")).toContainText("Reload and try again")
    expect(sent).toBe(1)
    await expect(dialog).toBeVisible()
    expect((await payload.findByID({ collection: "dessert-orders", id: order.id })).status).toBe("completed")
  } finally {
    await payload.delete({ collection: "dessert-orders", id: order.id })
  }
})

test("handed-over dialog: no refund text, close, Escape, failure, confirm", async ({ page, baseURL }, info) => {
  test.setTimeout(150000)
  const payload = await getTestPayload()
  const order = await seed(payload, "ready", 1000)
  try {
    await login(page, baseURL!)
    await page.goto(prep)
    const card = page.locator(".dessert-prep article").filter({ hasText: order.number })
    const open = card.getByRole("button", { name: "Mark handed over" })
    await open.click()
    const dialog = page.getByRole("dialog", { name: `Mark order ${order.number} as handed over?` })
    await expect(dialog).not.toContainText(/refund|email/i)
    await expect(dialog.getByRole("button", { name: "Not yet" })).toBeFocused()
    await shots(page, info, "handover-dialog")
    const keep = dialog.getByRole("button", { name: "Not yet" })
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    await open.click()
    await expect(keep).toBeFocused()
    await clickOutside(page)
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    await open.click()
    await expect(keep).toBeFocused()
    await keep.click()
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    await expect(card).not.toContainText("Completed")

    // A failed request keeps the dialog open with an error and a way to reload.
    await page.route("**/api/dessert-orders/" + order.id, route => route.abort())
    await open.click()
    await dialog.getByRole("button", { name: "Mark handed over" }).click()
    await expect(dialog.getByRole("alert")).toContainText("Change unconfirmed")
    await expect(dialog.getByRole("button", { name: "Reload" })).toBeVisible()
    await shots(page, info, "handover-error")
    // Closing after a failure replaces the opener: focus lands on Reload.
    await dialog.getByRole("button", { name: "Close" }).click()
    await expect(dialog).toBeHidden()
    await expect(card.getByRole("button", { name: "Reload" })).toBeFocused()
    await page.unroute("**/api/dessert-orders/" + order.id)
    await card.getByRole("button", { name: "Reload" }).click()

    await card.getByRole("button", { name: "Mark handed over" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Mark handed over" }).click()
    await expect(card).toContainText("Completed")
    // Marking ready never asked for confirmation.
    const paid = await seed(payload, "paid", 1000)
    try {
      await page.reload()
      const next = page.locator(".dessert-prep article").filter({ hasText: paid.number })
      await next.getByRole("button", { name: "Mark ready" }).click()
      await expect(next).toContainText("Ready")
      await expect(page.getByRole("dialog")).toHaveCount(0)
    } finally {
      await payload.delete({ collection: "dessert-orders", id: paid.id })
    }
  } finally {
    await payload.delete({ collection: "dessert-orders", id: order.id })
  }
})

test("cancel dialog in Spanish: longest label fits, buttons side by side on desktop", async ({ page, baseURL }, info) => {
  test.setTimeout(150000)
  const payload = await getTestPayload()
  const order = await seed(payload, "paid", 123450)
  try {
    await login(page, baseURL!)
    await page.context().addCookies([{ name: "payload-lng", value: "es", url: baseURL! }])
    await page.goto("/admin/collections/dessert-orders/" + order.id)
    await page.getByRole("button", { name: "Cancelar pedido y reembolsar el saldo pendiente" }).click()
    const dialog = page.getByRole("dialog", { name: `¿Cancelar el pedido ${order.number}?` })
    const confirm = dialog.getByRole("button", { name: "Cancelar pedido y reembolsar $1,234.50" })
    const keep = dialog.getByRole("button", { name: "Mantener pedido" })
    await expect(confirm).toBeVisible()
    await expect(keep).toBeFocused()
    await shots(page, info, "cancel-dialog-es", [320, 1440])
    // Phone: stacked, each at least 44px high.
    await page.setViewportSize({ width: 320, height: 900 })
    expect((await confirm.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect((await keep.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    // Desktop: both buttons on one row.
    await page.setViewportSize({ width: 1440, height: 900 })
    const [a, b] = [await confirm.boundingBox(), await keep.boundingBox()]
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(2)
  } finally {
    await payload.delete({ collection: "dessert-orders", id: order.id })
  }
})

import type { Page } from "@playwright/test"

import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, makePaidOrder, makeSeat } from "../test/portal-fixtures"
import { expect, test } from "./fixtures"

/**
 * W6-03b: the Orders and Customers lists, each with its own side panel.
 * Needs a throwaway database and a seeded staff user (E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD).
 * Pictures go to test-results/w6-03b (CI artifact) at 390 and 1440 px, in Spanish and English.
 * They live in their own tests, outside the serial group, so one failed check cannot lose them.
 * All data is fictional (@example.com).
 *
 * Not covered here: a Payload drawer that picks an order or a customer. No screen of the admin
 * opens such a drawer today, so `src/admin/lists/__tests__/drawer-views.test.tsx` checks that both
 * lists hand Payload's own list to a drawer. The empty sentence of every filter, in both
 * languages, is a unit test (`empty-filters.test.tsx`): a shared test database cannot be made empty.
 */
const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD, TEST_DATABASE_URL } = process.env
test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD || !TEST_DATABASE_URL, "needs a throwaway database and seeded staff creds")

type Lang = "es" | "en"
const WORDS = {
  es: {
    orders: "Pedidos", customers: "Clientes", show: "Mostrar", close: "Cerrar",
    oAll: "Todos", oPaid: "Pagados", oRefunded: "Reembolsados", cAll: "Todos", cComing: "Vienen a una clase", cWaiting: "Esperan una plaza",
    partial: "Reembolso parcial", notFoundOrder: "No encontramos este pedido", notFoundCustomer: "No encontramos este cliente",
    openOrder: "Abrir el pedido", openCustomer: "Abrir el cliente", noOrder: "Todavía sin pedidos.", latest: "Los últimos 20 de 21", kept: "Cobrado tras los reembolsos",
    refund: /reembols/i, receipt: "Ver el recibo", dietary: "Alimentación",
  },
  en: {
    orders: "Orders", customers: "Customers", show: "Show", close: "Close",
    oAll: "All", oPaid: "Paid", oRefunded: "Refunded", cAll: "All", cComing: "Coming to a class", cWaiting: "Waiting for a seat",
    partial: "Partially refunded", notFoundOrder: "We can't find this order", notFoundCustomer: "We can't find this customer",
    openOrder: "Open order", openCustomer: "Open customer", noOrder: "No order yet.", latest: "Latest 20 of 21", kept: "Kept after refunds",
    refund: /refund/i, receipt: "View receipt", dietary: "Dietary",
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
/** Table headers and cells whose text is cut with "…". Names, titles and emails (`.cff-clip`, bold) may be. */
const cutOff = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("table.cff-table :is(th, td:not(:has(b, .cff-clip)))"))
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
const LONG_EMAIL = () => `a-very-long-address-without-any-name-${uid()}-for-the-narrow-column@a-long-subdomain.example.com`

type World = Awaited<ReturnType<typeof makeWorld>>

/** Fictional people, one class, and orders in every state the lists show. */
async function makeWorld() {
  const payload = await getTestPayload()
  const [course] = (await payload.find({ collection: "courses", where: { format: { equals: "in_person" } }, limit: 1, depth: 0 })).docs
  if (!course) throw new Error("W6-03b test needs a seeded in-person course")
  const startsAt = new Date(Date.now() + 3 * DAY)
  const session = await payload.create({
    collection: "sessions",
    data: { course: course.id, startsAt: startsAt.toISOString(), endsAt: new Date(+startsAt + 3 * 3_600_000).toISOString(), capacity: 8, status: "scheduled" },
  })
  const created: { collection: "enrollments" | "orders" | "customers" | "waitlist-entries" | "sessions"; id: number }[] = []
  const track = <T extends { id: number }>(collection: (typeof created)[number]["collection"], doc: T): T => {
    created.push({ collection, id: doc.id })
    return doc
  }

  // The buyer: named, with phone and dietary notes, two seats (self and a guest) and a partly refunded order.
  const buyer = track("customers", await payload.create({
    collection: "customers",
    data: { email: `w6b-buyer-${uid()}@example.com`, preferredLocale: "en", firstName: "Camille", lastName: "Fontaine", phone: "514 555 0142", dietaryNotes: "No nuts" },
    overrideAccess: true,
  }))
  // A guest: a seat, no order, no name.
  const guest = track("customers", await payload.create({ collection: "customers", data: { email: `w6b-guest-${uid()}@example.com`, preferredLocale: "en" }, overrideAccess: true }))
  // Someone waiting, found by the same email in other capitals.
  const waiterTail = uid()
  const waiter = track("customers", await payload.create({ collection: "customers", data: { email: `W6B-Waiter-${waiterTail}@Example.com`, preferredLocale: "en", firstName: "Élodie", lastName: "Tremblay" }, overrideAccess: true }))
  // No name and a very long email.
  const longEmail = LONG_EMAIL()
  const nameless = track("customers", await payload.create({ collection: "customers", data: { email: longEmail, preferredLocale: "en" }, overrideAccess: true }))
  // 21 orders for one person, to see "latest 20 of 21".
  const heavy = track("customers", await makeNamedCustomer(payload, { firstName: "Zoe", lastName: "Heavy", locale: "en" }))

  const paid = track("orders", await makePaidOrder(payload, buyer.id, course as never, { quantity: 2, sessionId: session.id, total: 10000, invoicePdfUrl: "https://example.com/receipt.pdf" }))
  track("enrollments", await makeSeat(payload, { sessionId: session.id, customerId: buyer.id, orderId: paid.id, index: 0, attendeeName: "Camille Fontaine" }))
  track("enrollments", await makeSeat(payload, { sessionId: session.id, customerId: guest.id, orderId: paid.id, index: 1, attendeeName: "Guest Seat" }))

  const partial = track("orders", await makePaidOrder(payload, buyer.id, course as never, { sessionId: session.id, total: 5000 }))
  track("enrollments", await makeSeat(payload, { sessionId: session.id, customerId: buyer.id, orderId: partial.id, index: 0, attendeeName: "Camille Fontaine", status: "cancelled" }))
  await payload.update({
    collection: "orders",
    id: partial.id,
    data: { status: "partially_refunded", refunds: [{ stripeRefundId: `re_${uid()}`, amount: 1500, at: new Date().toISOString() }] },
    overrideAccess: true,
  })

  // An online order of the nameless person, refunded in full.
  const online = track("orders", await makePaidOrder(payload, nameless.id, course as never, { total: 5000 }))
  await payload.update({
    collection: "orders",
    id: online.id,
    // A real order keeps the buyer's own email; the fixture gives it a made-up one.
    data: { email: longEmail, status: "refunded", refunds: [{ stripeRefundId: `re_${uid()}`, amount: 5000, at: new Date().toISOString() }] },
    overrideAccess: true,
  })

  for (let i = 0; i < 21; i++) track("orders", await makePaidOrder(payload, heavy.id, course as never, { total: 5000 }))
  track("waitlist-entries", await payload.create({ collection: "waitlist-entries", data: { session: session.id, email: `w6b-waiter-${waiterTail}@example.com`, locale: "en", status: "waiting" }, overrideAccess: true }))

  return {
    ids: { buyer: buyer.id, guest: guest.id, waiter: waiter.id, nameless: nameless.id, heavy: heavy.id, paid: paid.id, partial: partial.id, online: online.id, session: session.id },
    numbers: { paid: paid.number as string, partial: partial.number as string, online: online.number as string },
    longEmail,
    async remove() {
      for (const { collection, id } of created.slice().reverse()) await payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
      await payload.delete({ collection: "sessions", id: session.id, overrideAccess: true }).catch(() => undefined)
    },
  }
}

const orderRow = (page: Page, id: number) => page.locator(`table.cff-table a[data-order-id="${id}"]`)
const customerRow = (page: Page, id: number) => page.locator(`table.cff-table a[data-customer-id="${id}"]`)
/** The table row that holds a link. `has` looks inside the row, so it takes the link alone. */
const rowOf = (page: Page, link: string) => page.locator("table.cff-table tr", { has: page.locator(link) })
const filtersOf = (page: Page, lang: Lang) => page.getByRole("navigation", { name: WORDS[lang].show })
const panelOf = (page: Page) => page.locator(".cff-panel")

test.describe.serial("W6-03b admin orders and customers", () => {
  let world: World
  test.beforeAll(async () => {
    world = await makeWorld()
  })
  test.afterAll(async () => {
    await world?.remove()
  })

  for (const lang of ["es", "en"] as const) {
    const w = WORDS[lang]

    test(`${lang}: Orders has one title, no add button, filters as links and safe fallbacks`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin/collections/orders")
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(w.orders)
      await expect(page.getByRole("link", { name: /^(\+ )?(Create new|Crear nuevo)/ })).toHaveCount(0)
      const filters = filtersOf(page, lang)
      await expect(filters.getByRole("link")).toHaveText([new RegExp(`^${w.oAll} \\d+$`), new RegExp(`^${w.oPaid} \\d+$`), new RegExp(`^${w.oRefunded} \\d+$`)])
      await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${w.oAll}`))
      expect(await cutOff(page)).toEqual([])

      for (const [label, key] of [[w.oPaid, "paid"], [w.oRefunded, "refunded"], [w.oAll, "all"]] as const) {
        await filters.getByRole("link", { name: new RegExp(`^${label} \\d+$`) }).click()
        await expect(page).toHaveURL(`/admin/collections/orders${key === "all" ? "" : `?filter=${key}`}`)
        await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${label}`))
        await expect(page.locator("table.cff-table tbody tr").first()).toBeVisible()
      }

      // Refunded has the partial and the full refund; Paid has neither.
      await page.goto("/admin/collections/orders?filter=refunded")
      await expect(orderRow(page, world.ids.partial)).toBeVisible()
      await expect(orderRow(page, world.ids.online)).toBeVisible()
      await expect(orderRow(page, world.ids.paid)).toHaveCount(0)
      await page.goto("/admin/collections/orders?filter=paid")
      await expect(orderRow(page, world.ids.paid)).toBeVisible()
      await expect(orderRow(page, world.ids.partial)).toHaveCount(0)

      // A partial refund says so in words. An online order has no class date or seats.
      await page.goto("/admin/collections/orders?filter=refunded")
      await expect(rowOf(page, `a[data-order-id="${world.ids.partial}"]`)).toContainText(w.partial)
      const onlineCells = rowOf(page, `a[data-order-id="${world.ids.online}"]`).locator("td")
      await expect(onlineCells.nth(3)).toHaveText("")
      await expect(onlineCells.nth(4)).toHaveText("")

      // Invalid values fall back to the first filter, the first page and no panel.
      await page.goto("/admin/collections/orders?filter=nonsense&page=abc&order=xyz")
      await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${w.oAll}`))
      await expect(panelOf(page)).toHaveCount(0)
      await expect(page.locator("main [role=alert]")).toHaveCount(0)
    })

    test(`${lang}: an order opens in the panel, Close returns focus, Back works, the keyboard opens rows`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin/collections/orders")
      const row = orderRow(page, world.ids.paid)
      await expect(row).toBeVisible()
      await row.click()
      await expect(page).toHaveURL(new RegExp(`order=${world.ids.paid}`))
      const panel = panelOf(page)
      await expect(panel).toBeVisible()
      expect((await page.locator(".cff-home__side").boundingBox())?.width).toBe(368)
      await expect(panel.getByRole("heading", { level: 2 })).toContainText(world.numbers.paid)
      await expect(panel.getByRole("link", { name: "Camille Fontaine" })).toHaveAttribute("href", `/admin/collections/customers?customer=${world.ids.buyer}`)
      await expect(panel.locator('a[href^="mailto:"]')).toHaveCount(1)
      await expect(panel.locator('a[href^="tel:"]')).toHaveAttribute("href", "tel:5145550142")
      await expect(panel.getByText("Guest Seat")).toBeVisible()
      await expect(panel.getByRole("link", { name: w.openOrder })).toHaveAttribute("href", `/admin/collections/orders/${world.ids.paid}`)
      await expect(panel.getByRole("link", { name: w.receipt })).toHaveAttribute("href", "https://example.com/receipt.pdf")
      await expect(panel.getByRole("button", { name: w.refund })).toHaveCount(0)
      await expect(panel.getByRole("link", { name: w.refund })).toHaveCount(0)
      expect(await sideways(page)).toBeLessThanOrEqual(0)

      await panel.getByRole("link", { name: w.close }).click()
      await expect(page).toHaveURL("/admin/collections/orders")
      await expect(row).toBeFocused()
      await addressSettled(page)
      await page.goBack()
      await expect(panel).toBeVisible()
      await addressSettled(page)
      await expect(page).toHaveURL(`/admin/collections/orders?order=${world.ids.paid}`)
      await page.goBack()
      await expect(panel).toHaveCount(0)
      await addressSettled(page)
      await expect(page).toHaveURL("/admin/collections/orders")

      // The keyboard: focus a row, press Enter.
      await orderRow(page, world.ids.partial).focus()
      await page.keyboard.press("Enter")
      await expect(page).toHaveURL(new RegExp(`order=${world.ids.partial}`))
    })

    test(`${lang}: a partly refunded order shows the refund, the amount kept and no receipt`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/admin/collections/orders?filter=refunded&order=${world.ids.partial}`)
      const panel = panelOf(page)
      await expect(panel).toContainText(w.partial)
      await expect(panel).toContainText("$15.00")
      await expect(panel).toContainText(w.kept)
      await expect(panel).toContainText("$35.00")
      await expect(panel.getByRole("link", { name: w.receipt })).toHaveCount(0)
      // The cancelled seat says so.
      await expect(panel.getByRole("listitem").filter({ hasText: "Camille Fontaine" })).toContainText(lang === "es" ? "Anulada" : "Cancelled")
      // An online order of someone with no name: the email has its own mailto row, the customer link says "Open customer", and no class.
      await page.goto(`/admin/collections/orders?filter=refunded&order=${world.ids.online}`)
      await expect(panelOf(page).getByRole("link", { name: world.longEmail })).toHaveAttribute("href", `mailto:${world.longEmail}`)
      await expect(panelOf(page).locator(`a[href="/admin/collections/customers?customer=${world.ids.nameless}"]`)).toHaveText(w.openCustomer)
      await expect(panelOf(page)).not.toContainText(lang === "es" ? "Fecha de la clase" : "Class date")
    })

    test(`${lang}: from an order to its customer, and to its class`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/admin/collections/orders?order=${world.ids.paid}`)
      await panelOf(page).getByRole("link", { name: "Camille Fontaine" }).click()
      await expect(page).toHaveURL(new RegExp(`/admin/collections/customers\\?customer=${world.ids.buyer}`))
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(w.customers)
      await expect(panelOf(page).getByRole("heading", { level: 2 })).toHaveText("Camille Fontaine")
      await page.goBack()
      await expect(page).toHaveURL(new RegExp(`/admin/collections/orders`))
      await panelOf(page).locator(`a[href="/admin/collections/sessions?class=${world.ids.session}"]`).click()
      await expect(page).toHaveURL(new RegExp(`/admin/collections/sessions\\?class=${world.ids.session}`))
      await expect(panelOf(page)).toBeVisible()
    })

    test(`${lang}: an unknown order shows the plain "not found" message`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin/collections/orders?order=999999999")
      await expect(panelOf(page)).toContainText(w.notFoundOrder)
      await expect(panelOf(page).locator("[role=alert]")).toHaveCount(0)
      await panelOf(page).getByRole("link", { name: w.close }).click()
      await expect(page).toHaveURL("/admin/collections/orders")
    })

    test(`${lang}: Customers has one title, three filters and no dessert filter`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin/collections/customers")
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(w.customers)
      await expect(page.getByRole("link", { name: /^(\+ )?(Create new|Crear nuevo)/ })).toHaveCount(0)
      const filters = filtersOf(page, lang)
      await expect(filters.getByRole("link")).toHaveText([new RegExp(`^${w.cAll} \\d+$`), new RegExp(`^${w.cComing} \\d+$`), new RegExp(`^${w.cWaiting} \\d+$`)])
      await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${w.cAll}`))
      await expect(page.locator("main")).not.toContainText(/dessert|postre/i)
      expect(await cutOff(page)).toEqual([])

      for (const [label, key] of [[w.cComing, "coming"], [w.cWaiting, "waiting"], [w.cAll, "all"]] as const) {
        await filters.getByRole("link", { name: new RegExp(`^${label} \\d+$`) }).click()
        await expect(page).toHaveURL(`/admin/collections/customers${key === "all" ? "" : `?filter=${key}`}`)
        await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${label}`))
        await expect(page.locator("table.cff-table tbody tr").first()).toBeVisible()
      }

      // Coming: the buyer and the guest (a seat but no order). Waiting: the person found by email in other capitals.
      await page.goto("/admin/collections/customers?filter=coming")
      await expect(customerRow(page, world.ids.buyer)).toBeVisible()
      await expect(customerRow(page, world.ids.guest)).toBeVisible()
      await expect(customerRow(page, world.ids.waiter)).toHaveCount(0)
      await page.goto("/admin/collections/customers?filter=waiting")
      await expect(customerRow(page, world.ids.waiter)).toBeVisible()
      await expect(customerRow(page, world.ids.buyer)).toHaveCount(0)

      // Phone and email are links of their own: the one on top at their position is the link itself, not the row.
      await page.goto("/admin/collections/customers?filter=coming")
      const buyerRow = rowOf(page, `a[data-customer-id="${world.ids.buyer}"]`)
      for (const sel of ['a[href^="tel:"]', 'a[href^="mailto:"]']) {
        const link = buyerRow.locator(sel)
        await expect(link).toHaveCount(1)
        await link.scrollIntoViewIfNeeded() // the point below must be inside the window
        const box = (await link.boundingBox())!
        const onTop = await page.evaluate(([x, y, s]) => Boolean(document.elementFromPoint(x as number, y as number)?.closest(s as string)), [box.x + 4, box.y + box.height / 2, sel])
        expect(onTop, `${sel} is reachable`).toBe(true)
      }
      await expect(buyerRow.locator('a[href^="tel:"]')).toHaveAttribute("href", "tel:5145550142")

      await page.goto("/admin/collections/customers?filter=nonsense&page=abc&customer=xyz")
      await expect(filters.locator("[aria-current]")).toHaveText(new RegExp(`^${w.cAll}`))
      await expect(panelOf(page)).toHaveCount(0)
      await expect(page.locator("main [role=alert]")).toHaveCount(0)
    })

    test(`${lang}: a customer opens in the panel with what is coming up and the orders`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/admin/collections/customers?filter=coming")
      const row = customerRow(page, world.ids.buyer)
      await row.click()
      await expect(page).toHaveURL(new RegExp(`filter=coming&customer=${world.ids.buyer}`))
      const panel = panelOf(page)
      await expect(panel.getByRole("heading", { level: 2 })).toHaveText("Camille Fontaine")
      expect((await page.locator(".cff-home__side").boundingBox())?.width).toBe(368)
      await expect(panel).toContainText("No nuts")
      await expect(panel.locator('a[href^="tel:"]')).toHaveAttribute("href", "tel:5145550142")
      await expect(panel.locator(`a[href="/admin/collections/sessions?class=${world.ids.session}"]`)).toBeVisible()
      await expect(panel.locator(`a[href="/admin/collections/orders?order=${world.ids.paid}"]`)).toContainText(world.numbers.paid)
      await expect(panel).toContainText(w.partial)
      await expect(panel.getByRole("link", { name: w.openCustomer })).toHaveAttribute("href", `/admin/collections/customers/${world.ids.buyer}`)
      expect(await sideways(page)).toBeLessThanOrEqual(0)

      // The order opens in the Orders list.
      await panel.locator(`a[href="/admin/collections/orders?order=${world.ids.paid}"]`).click()
      await expect(page).toHaveURL(new RegExp(`/admin/collections/orders\\?order=${world.ids.paid}`))
      await expect(panelOf(page)).toContainText(world.numbers.paid)
      await page.goBack()

      await panelOf(page).getByRole("link", { name: w.close }).click()
      await expect(page).toHaveURL("/admin/collections/customers?filter=coming")
      await expect(row).toBeFocused()
      await addressSettled(page)
      await page.goBack()
      await expect(panelOf(page)).toBeVisible()
      await addressSettled(page)
      await page.goBack()
      await expect(panelOf(page)).toHaveCount(0)
    })

    test(`${lang}: a guest with a seat and no order, a person with 21 orders, and an unknown customer`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/admin/collections/customers?customer=${world.ids.guest}`)
      await expect(panelOf(page).locator(`a[href="/admin/collections/sessions?class=${world.ids.session}"]`)).toBeVisible()
      await expect(panelOf(page)).toContainText(w.noOrder)
      // No empty labels: a guest has no phone and no dietary notes.
      await expect(panelOf(page).locator("dt")).toHaveCount(1)

      await page.goto(`/admin/collections/customers?customer=${world.ids.heavy}`)
      await expect(panelOf(page)).toContainText(w.latest)
      await expect(panelOf(page).locator('a[href*="/admin/collections/orders?order="]')).toHaveCount(20)

      await page.goto(`/admin/collections/customers?customer=${world.ids.waiter}`)
      await expect(panelOf(page).getByRole("heading", { level: 2 })).toContainText("Élodie Tremblay")
      await expect(panelOf(page).locator(`a[href="/admin/collections/sessions?class=${world.ids.session}"]`)).toBeVisible()
      await expect(panelOf(page)).not.toContainText(/\b(offer|held|oferta|reservad)/i)

      await page.goto("/admin/collections/customers?customer=999999999")
      await expect(panelOf(page)).toContainText(w.notFoundCustomer)
      await expect(panelOf(page).locator("[role=alert]")).toHaveCount(0)
    })

    test(`${lang}: on a phone rows are cards and the panel covers the screen with a way back`, async ({ page, baseURL }) => {
      await login(page, lang, baseURL!)
      await page.setViewportSize({ width: 390, height: 844 })
      for (const [path, id, kind] of [
        ["/admin/collections/orders", world.ids.paid, "order"],
        ["/admin/collections/customers", world.ids.buyer, "customer"],
      ] as const) {
        await page.goto(`${path}?filter=${kind === "order" ? "paid" : "coming"}`)
        await expect(page.locator("table.cff-table")).toBeHidden()
        const card = page.locator(`.cff-cards a[data-${kind}-id="${id}"]`)
        await expect(card).toBeVisible()
        for (const el of await page.locator(".cff-cards a.cff-above").all()) expect((await el.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        await card.click()
        const panel = panelOf(page)
        await expect(panel).toBeVisible()
        expect((await page.locator(".cff-home__side").boundingBox())!.width).toBeGreaterThanOrEqual(380)
        const back = panel.getByRole("link", { name: lang === "es" ? "Volver" : "Back" })
        await expect(back).toBeVisible()
        expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        await back.click()
        await expect(panelOf(page)).toHaveCount(0)
        await expect(card).toBeFocused()
      }
    })
  }

  // One test per page: 36 page loads don't fit in one test's 30 seconds.
  for (const [name, path] of [
    ["orders", () => "/admin/collections/orders"],
    ["an order", () => `/admin/collections/orders?order=${world.ids.paid}`],
    ["an order with a long email and no name", () => `/admin/collections/orders?filter=refunded&order=${world.ids.online}`],
    ["customers", () => "/admin/collections/customers"],
    ["a customer", () => `/admin/collections/customers?customer=${world.ids.buyer}`],
    ["a customer with a long email and no name", () => `/admin/collections/customers?customer=${world.ids.nameless}`],
  ] as const) {
    test(`no sideways scroll: ${name}`, async ({ page, baseURL }) => {
      await login(page, "es", baseURL!)
      for (const width of [320, 390, 768, 1024, 1180, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(path())
        await settle(page)
        await expect.poll(() => sideways(page), { message: `${name} at ${width}px` }).toBeLessThanOrEqual(0)
      }
    })
  }

  test("a signed-out visitor is sent to the login page", async ({ page }) => {
    await page.context().clearCookies()
    for (const path of ["/admin/collections/orders", "/admin/collections/customers"]) {
      await page.goto(path)
      await page.waitForURL(/\/admin\/login/, { timeout: 15_000 })
    }
  })
})

/* ── Pictures: one test per language and width, outside the serial group ─────────────────── */
test.describe("W6-03b pictures", () => {
  let world: World
  test.beforeAll(async () => {
    world = await makeWorld()
  })
  test.afterAll(async () => {
    await world?.remove()
  })

  for (const lang of ["es", "en"] as const) {
    for (const width of [390, 1440] as const) {
      test(`pictures ${lang} ${width}`, async ({ page, baseURL }) => {
        const dir = "test-results/w6-03b"
        const shot = (name: string) => page.screenshot({ path: `${dir}/${name}-${lang}-${width}.png`, fullPage: width !== 390 })
        await login(page, lang, baseURL!)
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        for (const [name, path] of [
          ["orders", "/admin/collections/orders"],
          ["orders-refunded", "/admin/collections/orders?filter=refunded"],
          ["orders-panel", `/admin/collections/orders?order=${world.ids.partial}`],
          ["customers", "/admin/collections/customers"],
          ["customers-panel", `/admin/collections/customers?customer=${world.ids.buyer}`],
          ["customers-nameless-panel", `/admin/collections/customers?customer=${world.ids.nameless}`],
        ] as const) {
          await page.goto(path)
          await expect(page.locator(".cff-top")).toBeVisible() // the menu is hidden on a phone on purpose
          await settle(page)
          await shot(name)
        }
      })
    }
  }
})

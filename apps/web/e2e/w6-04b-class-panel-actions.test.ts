import { makeCourse, makeSession } from "../test/fixtures"
import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, makePaidOrder, makeSeat } from "../test/portal-fixtures"
import { expect, test } from "./fixtures"

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD, TEST_DATABASE_URL } = process.env
test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD || !TEST_DATABASE_URL, "Needs test database and staff credentials")

for (const lang of ["en", "es"] as const) {
  test(`class panel actions in ${lang}`, async ({ page, baseURL }) => {
    test.setTimeout(120000)
    const payload = await getTestPayload()
    const cleanup: (() => Promise<unknown>)[] = []
    const track = <T extends { id: number }>(collection: "customers" | "sessions" | "orders" | "courses" | "waitlist-entries" | "enrollments", doc: T) => {
      cleanup.unshift(() => payload.delete({ collection, id: doc.id }))
      return doc
    }
    try {
      const course = track("courses", await makeCourse(payload, "in_person"))
      const customer = track("customers", await makeNamedCustomer(payload))
      const session = track("sessions", await makeSession(payload, course.id))
      const id = session.id
      // A zero balance exercises a real cancellation without a payment provider.
      const order = track("orders", await makePaidOrder(payload, customer.id, course, { sessionId: id, total: 0 }))
      const seat = track("enrollments", await makeSeat(payload, { sessionId: id, customerId: customer.id, orderId: order.id, index: 0 }))
      const entry = track("waitlist-entries", await payload.create({
        collection: "waitlist-entries", data: { session: id, email: `queue-${uid()}@example.com`, locale: "en", status: "waiting" },
      }))
      const second = track("waitlist-entries", await payload.create({
        collection: "waitlist-entries", data: { session: id, email: `queue-${uid()}@example.com`, locale: "en", status: "waiting" },
      }))
      const api = "/api/admin-class"
      const cancel = `/api/enrollments/${seat.id}/cancel`
      const attendance = `/api/enrollments/${seat.id}/attendance`
      async function refused(origin: string) {
        for (const [url, data] of [
          [api, { id, action: "email" }], [api, { id, action: "cancel" }], [api, { id, action: "preview" }],
          [cancel, { mode: "full" }], [attendance, { attendance: "present" }],
        ] as const) {
          expect([401, 403]).toContain((await page.request.post(url, { data, headers: { Origin: origin } })).status())
        }
        expect([401, 403]).toContain((await page.request.get(cancel, { headers: { Origin: origin } })).status())
      }
      await refused(new URL(baseURL!).origin)
      await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL! }])
      await page.goto("/admin/login")
      await page.locator("#field-email").fill(E2E_STAFF_EMAIL!)
      await page.locator("#field-password").fill(E2E_STAFF_PASSWORD!)
      await page.locator("form button[type=submit]").click()
      await page.waitForURL(/\/admin\/?$/, { timeout: 30000 })
      await refused("https://example.invalid")
      await page.setViewportSize({ width: 1440, height: 960 })
      await page.goto("/admin/collections/waitlist-entries?filter=all")
      const rows = page.locator(`table a[data-class-id="${id}"]`)
      await expect(rows).toHaveCount(2)
      await rows.nth(1).press("Enter")
      await page.locator(".cff-panel__close").press("Enter")
      await expect(rows.nth(1)).toBeFocused()
      await payload.update({ collection: "waitlist-entries", id: second.id, data: { status: "removed" } })
      await page.goto(`/admin/collections/sessions?class=${id}`)
      const panel = page.locator(".cff-panel")
      const dialog = panel.getByRole("dialog")
      const confirm = dialog.locator(".cff-risk")
      const failOnce = (url: string) => page.route("**" + url, route => route.fulfill({ status: 503, json: {} }), { times: 1 })
      async function capture(name: string) {
        for (const width of [390, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 960 })
          const element = name === "panel" ? panel : dialog
          await expect(element).toBeVisible()
          expect(await element.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
          if (width === 390 || width === 1440) await page.screenshot({ path: `test-results/w6-04b/${lang}-${name}-${width}.png` })
        }
      }
      await expect(panel.locator("select")).toHaveCount(0)
      await capture("panel")
      const email = panel.locator(".cff-sec button.cff-btn")
      await failOnce(api)
      await email.press("Enter")
      await expect(panel.getByRole("status")).toContainText(/Could not|No se pudo/)
      await email.press("Enter")
      await expect(panel.getByRole("status")).toContainText("1")
      await expect(email).toHaveCount(0)
      await expect(panel).toContainText(/Already emailed|Correo enviado/)
      expect((await payload.findByID({ collection: "waitlist-entries", id: entry.id })).status).toBe("notified")

      await payload.update({ collection: "waitlist-entries", id: second.id, data: { status: "waiting" } })
      const send = () => page.request.post(api, { data: { id, action: "email" }, headers: { Origin: new URL(baseURL!).origin } })
      const responses = await Promise.all([send(), send()])
      expect(responses.some(r => r.ok())).toBe(true)
      expect((await payload.findByID({ collection: "waitlist-entries", id: second.id })).status).toBe("notified")
      expect((await send()).status()).toBe(409)

      const jobs = await payload.find({ collection: "payload-jobs", sort: "-createdAt", limit: 300, depth: 0 })
      for (const row of [entry, second]) {
        expect(jobs.docs.filter(job => (job.input as { idempotencyKey?: string } | null)?.idempotencyKey === `waitlist-${row.id}`)).toHaveLength(1)
      }

      for (const name of ["seat", "class"] as const) {
        if (name === "class") {
          const balance = track("orders", await makePaidOrder(payload, customer.id, course, { sessionId: id }))
          track("enrollments", await makeSeat(payload, { sessionId: id, customerId: customer.id, orderId: balance.id, index: 0 }))
        }
        const trigger = panel.locator(name === "seat" ? "li .cff-cancel" : ".cff-cancel").last()
        await trigger.press("Enter")
        await expect(confirm).toBeVisible()
        if (name === "class") await expect(dialog.locator("strong")).toContainText("50")
        else await expect(dialog.getByRole("radio")).toHaveCount(2)
        await capture(name)
        await page.keyboard.press("Escape")
        await expect(trigger).toBeFocused()
        await trigger.press("Enter")
        await expect(confirm).toBeVisible()
        await failOnce(name === "seat" ? cancel : api)
        await confirm.press("Enter")
        await expect(dialog.getByRole("alert")).toBeVisible()
        await page.keyboard.press("Escape")
        await trigger.press("Enter")
        await confirm.press("Enter")
        await expect(dialog).toHaveCount(0)
        if (name === "seat") await expect(panel.locator("li .cff-cancel")).toHaveCount(0)
        else await expect(panel).toContainText(/few minutes|unos minutos/)
      }
      await expect(panel.locator(".cff-cancel")).toHaveCount(0)

      const past = track("sessions", await makeSession(payload, course.id))
      await payload.update({ collection: "sessions", id: past.id, data: { startsAt: new Date(Date.now() - 86400000).toISOString() } })
      const paid = track("orders", await makePaidOrder(payload, customer.id, course, { sessionId: past.id }))
      const present = track("enrollments", await makeSeat(payload, { sessionId: past.id, customerId: customer.id, orderId: paid.id, index: 0 }))
      await page.goto(`/admin/collections/sessions?class=${past.id}`)
      const select = panel.locator("select")
      await expect(select).toBeVisible()
      await expect(panel.locator(".cff-cancel")).toHaveCount(0)
      await failOnce(`/api/enrollments/${present.id}/attendance`)
      await select.selectOption("absent")
      await expect(panel.getByRole("alert")).toBeVisible()
      await expect(select).toHaveValue("unknown")
      for (const value of ["present", "absent", "unknown"]) {
        await expect(select).toHaveAttribute("aria-disabled", "false")
        await select.selectOption(value)
        await expect.poll(async () => (await payload.findByID({ collection: "enrollments", id: present.id })).attendance).toBe(value)
      }
    } finally {
      for (const remove of cleanup) await remove()
    }
  })
}

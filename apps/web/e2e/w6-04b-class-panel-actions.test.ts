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
          if (name === "panel") {
            await expect(panel.locator("dialog")).toBeHidden()
            await expect(dialog).toHaveCount(0)
            const buttons = panel.locator(".cff-cancel")
            await expect(buttons).toHaveCount(2)
            expect(await buttons.evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().height >= 44))).toBe(true)
          } else {
            const expectedWidth = Math.min(460, width - 32)
            await expect(dialog).toHaveCSS("width", expectedWidth + "px")
            await expect(dialog).toHaveCSS("padding", "24px")
            await expect(dialog).toHaveCSS("position", "fixed")
            const box = (await dialog.boundingBox())!
            expect(box.x).toBeCloseTo((width - expectedWidth) / 2, 0)
            expect(box.y).toBeCloseTo((page.viewportSize()!.height - box.height) / 2, 0)
          }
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
      await expect(email).toBeEnabled()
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

      const balance = track("orders", await makePaidOrder(payload, customer.id, course, { sessionId: id }))
      let bookedId: number
      for (const name of ["seat", "class"] as const) {
        if (name === "class") {
          bookedId = track("enrollments", await makeSeat(payload, { sessionId: id, customerId: customer.id, orderId: balance.id, index: 0 })).id
        }
        const trigger = panel.locator(name === "seat" ? "li .cff-cancel" : ".cff-cancel").last()
        await trigger.press("Enter")
        await expect(confirm).toBeVisible()
        if (name === "class") await expect(dialog.locator("strong")).toContainText("50")
        else {
          await expect(dialog.getByRole("radio")).toHaveCount(2)
          await expect(dialog).toContainText(/guest|invitado/)
          const policy = dialog.locator("label").filter({ has: page.locator('input[value="policy"]') })
          await expect(policy).toHaveText(lang === "en" ? "No refund or credit" : "Sin reembolso ni crédito")
          await expect(policy).not.toContainText(/%|\$/)
        }
        await capture(name)
        if (name === "class") {
          for (let i = 0; i < 25; i++) {
            await page.keyboard.press("Escape")
            await page.keyboard.press("Enter")
            await expect(dialog.getByRole("heading")).toHaveText(/Cancel class|Cancelar clase/)
            await expect(confirm).toBeVisible()
          }
        }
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

      const cancelled = lang === "en" ? "This class is cancelled." : "Esta clase está cancelada."
      await payload.update({ collection: "enrollments", id: bookedId!, data: {
        status: "cancelled", cancellationOutcome: "refund", cancellationAmount: 5000,
      } })
      await page.reload()
      await expect(panel.locator(".cff-panel__off")).toContainText(/few minutes|unos minutos/)
      await payload.update({ collection: "orders", id: balance.id, data: {
        refunds: [{ stripeRefundId: `re_${uid()}`, amount: 5000, enrollment: bookedId!, at: new Date().toISOString() }],
      } })
      await page.reload()
      await expect(panel.locator(".cff-panel__off")).toHaveText(cancelled)

      const empty = track("sessions", await makeSession(payload, course.id))
      await page.goto(`/admin/collections/sessions?class=${empty.id}`)
      await panel.locator(".cff-cancel").press("Enter")
      await confirm.press("Enter")
      await expect(panel.locator(".cff-panel__off")).toHaveText(cancelled)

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

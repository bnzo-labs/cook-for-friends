import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, makePaidOrder } from "../test/portal-fixtures"
import { expect, test } from "./fixtures"

test.skip(!process.env.TEST_DATABASE_URL, "Requires a throwaway database with an in-person course")

for (const role of ["admin", "staff"] as const) {
  test(`${role} cannot edit orders or save incomplete classes`, async ({ page, baseURL }) => {
    test.setTimeout(120_000)
    const payload = await getTestPayload()
    const [course] = (await payload.find({ collection: "courses", where: { format: { equals: "in_person" } }, limit: 1 })).docs
    if (!course) throw Error("Missing in-person course")
    const email = `forms-${uid()}@example.com`
    const password = crypto.randomUUID()
    const user = await payload.create({ collection: "users", data: { role, email, password }, overrideAccess: true })
    const buyer = await makeNamedCustomer(payload)
    const order = await makePaidOrder(payload, buyer.id, course as never)
    try {
      expect(user.role).toBe(role)
      const api = page.request
      expect((await api.post("/api/users/login", { data: { email, password } })).ok()).toBe(true)
      const url = `/api/orders/${order.id}?depth=0`
      const before = await api.get(url)
      expect(before.status()).toBe(200)
      expect((await api.patch(url, { data: { status: "refunded" } })).status()).toBe(403)
      expect(await (await api.get(url)).json()).toEqual(await before.json())

      const startsAt = "2035-01-02T10:00:00.000Z"
      const endsAt = "2035-01-02T12:00:00.000Z"
      const base = { course: course.id, startsAt }
      const cases: [object, string[]][] = [
        [{}, ["course", "startsAt", "endsAt", "capacity"]],
        [base, ["endsAt", "capacity"]],
        [{ ...base, capacity: 1 }, ["endsAt"]],
        [{ ...base, endsAt }, ["capacity"]],
        [{ ...base, endsAt: "2035-01-01T12:00:00.000Z", capacity: 1 }, ["endsAt"]],
        [{ ...base, endsAt, capacity: 0 }, ["capacity"]],
        [{ ...base, endsAt, capacity: 2.5 }, ["capacity"]],
      ]
      for (const [data, paths] of cases) {
        const response = await api.post("/api/sessions", { data })
        expect(response.status()).toBe(400)
        const errors = (await response.json()).errors[0].data.errors
        expect(errors.map((error: { path: string }) => error.path)).toEqual(expect.arrayContaining(paths))
      }
      if (role === "staff") return
      for (const lang of ["es", "en"]) {
        await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL! }])
        for (const width of [390, 1440]) {
          await page.setViewportSize({ width, height: 900 })
          const picture = (name: string) => page.screenshot({ fullPage: true, path: `test-results/w6-10a/${name}-${lang}-${width}.png` })
          const save = page.locator("#action-save")
          await page.goto("/admin/collections/sessions/create")
          await save.click()
          for (const field of ["course", "startsAt", "endsAt", "capacity"]) {
            await expect(page.locator(`.field-type:has(#field-${field}) .field-error`).first()).toBeVisible()
          }
          await picture("sessions")
          await page.goto(`/admin/collections/orders/${order.id}`)
          await expect(page.getByTestId("money-discountTotal")).toContainText(lang === "es" ? "Descuento" : "Discount")
          await expect(save).toHaveCount(0)
          await expect(page.locator(".array-field__add-row, .array-field__remove-row")).toHaveCount(0)
          await picture("orders")
        }
      }
    } finally {
      await payload.delete({ collection: "orders", id: order.id })
      await payload.delete({ collection: "customers", id: buyer.id })
      await payload.delete({ collection: "users", id: user.id })
    }
  })
}

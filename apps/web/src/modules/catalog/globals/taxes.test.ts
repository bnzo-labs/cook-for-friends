import { beforeEach, expect, it, vi } from "vitest"
import { checkTaxChange } from "./taxes"

const { retrieve, list } = vi.hoisted(() => ({ retrieve: vi.fn(), list: vi.fn() }))
vi.mock("@/lib/stripe", () => ({
  getStripeClient: () => ({ tax: { settings: { retrieve }, registrations: { list } } }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  retrieve.mockResolvedValue({ status: "active" })
  list.mockReturnValue([{ country: "US" }, { country: "CA" }])
})

it("requires an active Canadian registration when enabling taxes", async () => {
  await checkTaxChange(false, true, "en")
  expect(list).toHaveBeenCalledWith({ status: "active" })
})

const setupError = { data: { errors: [{ path: "chargeTaxes", message: expect.stringContaining("Canadian") }] } }
it("refuses incomplete settings", async () => {
  retrieve.mockResolvedValue({ status: "pending" })
  await expect(checkTaxChange(false, true, "en")).rejects.toMatchObject(setupError)
  expect(list).not.toHaveBeenCalled()
})
it("refuses registrations outside Canada only", async () => {
  list.mockReturnValue([{ country: "US" }])
  await expect(checkTaxChange(undefined, true, "en")).rejects.toMatchObject(setupError)
})
it("reports connectivity failures separately", async () => {
  retrieve.mockRejectedValue(new Error())
  await expect(checkTaxChange(false, true, "en")).rejects.toMatchObject({
    data: { errors: [{ path: "chargeTaxes", message: expect.stringContaining("Try again") }] },
  })
})
it("skips Stripe for unrelated saves and disabling", async () => {
  await checkTaxChange(true, false, "fr")
  await checkTaxChange(true, true, "fr")
  await checkTaxChange(false, undefined, "fr")
  expect(retrieve).not.toHaveBeenCalled()
})

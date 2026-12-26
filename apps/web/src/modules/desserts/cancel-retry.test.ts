import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { cancelDessertOrder } from "./cancel"

const ports = vi.hoisted(() => ({
  list: vi.fn(), create: vi.fn(), findByID: vi.fn(), update: vi.fn(),
  auth: async () => ({ user: { collection: "users", role: "staff", id: 1 } }),
}))
vi.mock("next/headers", () => ({ headers: () => new Headers() }))
vi.mock("@/lib/payload", () => ({ getPayload: () => ports }))
vi.mock("@/lib/stripe", () => ({ getStripeClient: () => ({ refunds: ports }) }))
vi.mock("@/modules/notifications", () => ({ enqueueEmail: vi.fn() }))
vi.mock("@/lib/tx", () => ({
  withTransaction: (run: (scope: unknown) => unknown) =>
    run({ db: { execute: vi.fn() }, tx: { req: { payload: ports } } }),
}))

const refund = { id: "re_test", amount: 500, status: "succeeded", created: 1800000000 }
beforeEach(() => {
  vi.resetAllMocks()
  ports.findByID.mockResolvedValue({ status: "cancelled", total: 500, stripePaymentIntentId: "pi_test" })
  ports.list.mockReturnValue([])
  ports.create.mockResolvedValue(refund)
  vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => { vi.restoreAllMocks() })

it("logs only identifiers when a refund throws", async () => {
  ports.create.mockRejectedValueOnce(Object.assign(new Error("buyer@example.org"), { code: "offline" }))
  expect(await cancelDessertOrder(42)).toBe("retry")
  expect(vi.mocked(console.error).mock.calls).toEqual([
    ["dessert.cancel.failed", { orderId: 42, name: "Error", code: "offline" }],
  ])
})

it("uses a fresh key after a failed Stripe refund", async () => {
  const failed = { ...refund, id: "re_failed", status: "failed" }
  ports.create.mockResolvedValueOnce(failed)
  expect(await cancelDessertOrder(42)).toBe("retry")
  ports.list.mockReturnValue([failed])
  expect(await cancelDessertOrder(42)).toBe("done")
  expect(ports.create.mock.calls.map(([, options]) => options.idempotencyKey)).toEqual([
    "dessert-cancel-pi_test-500-0", "dessert-cancel-pi_test-500-1",
  ])
})

it("refunds only the outstanding balance after a Dashboard partial", async () => {
  ports.list.mockReturnValue([{ ...refund, id: "re_partial", amount: 150 }])
  ports.create.mockResolvedValue({ ...refund, amount: 350 })
  expect(await cancelDessertOrder(42)).toBe("done")
  expect(ports.create).toHaveBeenCalledWith(
    { payment_intent: "pi_test", amount: 350 }, { idempotencyKey: ["dessert-cancel", "pi_test", 350, 1].join("-") },
  )
})

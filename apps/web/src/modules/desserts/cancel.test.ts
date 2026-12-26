import { beforeEach, expect, it, vi } from "vitest"
import { cancelDessertOrder } from "./cancel"

const ports = vi.hoisted(() => ({
  auth: vi.fn(), execute: vi.fn(), findByID: vi.fn(), update: vi.fn(),
  create: vi.fn(), list: vi.fn(), enqueueEmail: vi.fn(),
}))
vi.mock("next/headers", () => ({ headers: () => new Headers() }))
vi.mock("@/lib/payload", () => ({ getPayload: () => ports }))
vi.mock("@/lib/stripe", () => ({ getStripeClient: () => ({ refunds: ports }) }))
vi.mock("@/modules/notifications", () => ({ enqueueEmail: ports.enqueueEmail }))
vi.mock("@/lib/tx", () => ({
  withTransaction: (run: (scope: unknown) => unknown) => run({ db: ports, tx: { req: { payload: ports } } }),
}))

const refund = { id: "re_test", amount: 500, status: "succeeded", created: 1800000000 }
beforeEach(() => {
  vi.resetAllMocks()
  ports.auth.mockResolvedValue({ user: { id: 1, collection: "users", role: "staff" } })
  ports.list.mockReturnValue([])
  ports.create.mockResolvedValue(refund)
})

it.each([null, { id: 1, collection: "customers", role: "admin" }])("rejects non-staff before order access (%j)", async user => {
  ports.auth.mockResolvedValue({ user })
  expect(await cancelDessertOrder(1)).toBe("forbidden")
  expect(ports.execute).not.toHaveBeenCalled()
  expect(ports.create).not.toHaveBeenCalled()
})

it.each(["paid", "ready"])("cancels %s before refund and ignores a second click", async status => {
  const order = { status, total: 500, stripePaymentIntentId: "pi_test", date: "2020-01-01" }
  ports.findByID.mockResolvedValue(order)
  ports.update.mockImplementation(({ data }) => Object.assign(order, data))
  expect(await cancelDessertOrder(1)).toBe("done")
  expect(ports.update.mock.calls[0]?.[0].data.status).toBe("cancelled")
  expect(ports.update.mock.invocationCallOrder[0]).toBeLessThan(ports.create.mock.invocationCallOrder[0]!)
  expect(await cancelDessertOrder(1)).toBe("done")
  expect(order.status).toBe("refunded")
  expect(ports.create).toHaveBeenCalledTimes(1)
  expect(ports.enqueueEmail).toHaveBeenCalledTimes(1)
})

it("reconciles a lost Stripe response before retrying", async () => {
  ports.findByID.mockResolvedValue({ status: "cancelled", total: 500, stripePaymentIntentId: "pi_test" })
  ports.create.mockRejectedValueOnce(new Error("timeout"))
  expect(await cancelDessertOrder(1)).toBe("retry")
  expect(ports.enqueueEmail).not.toHaveBeenCalled()
  ports.list.mockReturnValue([refund])
  expect(await cancelDessertOrder(1)).toBe("done")
  expect(ports.create).toHaveBeenCalledTimes(1)
  expect(ports.enqueueEmail).toHaveBeenCalledTimes(1)
})

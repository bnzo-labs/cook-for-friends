import { beforeEach, describe, expect, it, vi } from "vitest"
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

describe("refunding a completed order", () => {
  const completed = (extra = {}) => ({ status: "completed", total: 1000, stripePaymentIntentId: "pi_test", refunds: [], ...extra })

  it("goes straight to refunded, never through cancelled, and emails the refunded amount", async () => {
    const order = completed()
    ports.findByID.mockResolvedValue(order)
    ports.update.mockImplementation(({ data }) => Object.assign(order, data))
    ports.create.mockResolvedValue({ ...refund, amount: 1000 })
    expect(await cancelDessertOrder(1)).toBe("done")
    expect(ports.update).toHaveBeenCalledTimes(1)
    expect(ports.update.mock.calls[0]?.[0].data.status).toBe("refunded")
    expect(ports.create).toHaveBeenCalledWith({ payment_intent: "pi_test", amount: 1000 }, expect.anything())
    expect(ports.enqueueEmail.mock.calls[0]?.[0].data).toMatchObject({ kind: "refunded", amount: 1000, total: 1000 })
    expect(await cancelDessertOrder(1)).toBe("done")
    expect(ports.create).toHaveBeenCalledTimes(1)
    expect(ports.enqueueEmail).toHaveBeenCalledTimes(1)
  })

  it("refunds only the balance and reports only that amount after an earlier partial refund", async () => {
    const earlier = { id: "re_early", amount: 400, status: "succeeded", created: 1800000000 }
    const order = completed({ refunds: [{ stripeRefundId: "re_early", amount: 400 }] })
    ports.findByID.mockResolvedValue(order)
    ports.update.mockImplementation(({ data }) => Object.assign(order, data))
    ports.list.mockReturnValue([earlier])
    ports.create.mockResolvedValue({ ...refund, amount: 600 })
    expect(await cancelDessertOrder(1)).toBe("done")
    expect(ports.create.mock.calls[0]?.[0].amount).toBe(600)
    expect(order.refunds).toHaveLength(2)
    expect(ports.enqueueEmail.mock.calls[0]?.[0].data).toMatchObject({ kind: "refunded", amount: 600, total: 1000 })
  })

  it("stays completed when Stripe fails and never refunds twice after a failed save", async () => {
    const order = completed()
    ports.findByID.mockResolvedValue(order)
    ports.update.mockImplementation(({ data }) => Object.assign(order, data))
    ports.create.mockRejectedValueOnce(new Error("offline"))
    expect(await cancelDessertOrder(1)).toBe("retry")
    expect(ports.update).not.toHaveBeenCalled()
    expect(order.status).toBe("completed")
    expect(ports.enqueueEmail).not.toHaveBeenCalled()
    // Stripe refunds but the save fails: the retry finds that refund and creates none.
    ports.update.mockRejectedValueOnce(new Error("db down"))
    ports.create.mockResolvedValue({ ...refund, amount: 1000 })
    expect(await cancelDessertOrder(1)).toBe("retry")
    expect(ports.create).toHaveBeenCalledTimes(2)
    ports.list.mockReturnValue([{ ...refund, amount: 1000 }])
    expect(await cancelDessertOrder(1)).toBe("done")
    expect(ports.create).toHaveBeenCalledTimes(2)
    expect(ports.enqueueEmail).toHaveBeenCalledTimes(1)
    expect(ports.enqueueEmail.mock.calls[0]?.[0].data).toMatchObject({ kind: "refunded", amount: 1000 })
  })

  it("has nothing to refund when the total is 0", async () => {
    ports.findByID.mockResolvedValue(completed({ total: 0 }))
    expect(await cancelDessertOrder(1)).toBe("invalid")
    expect(ports.create).not.toHaveBeenCalled()
    expect(ports.update).not.toHaveBeenCalled()
  })
})

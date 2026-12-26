import { expect, it, vi } from "vitest"
import type Stripe from "stripe"
import { processStripeEvent } from "../webhook/envelope"

const { classPrepare, dessertPrepare } = vi.hoisted(() => ({ classPrepare: vi.fn(), dessertPrepare: vi.fn() }))
vi.mock("../webhook/handlers/completed-prepare", () => ({ prepareCompleted: classPrepare }))
vi.mock("@/modules/desserts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/desserts")>()),
  prepareDessertEvent: dessertPrepare,
}))
vi.mock("../server/tx", () => ({ executorFor: async () => ({ execute: async () => ({ rows: [] }) }) }))

it.each(["class", "dessert"])("routes %s checkout only to its own prepare phase", async (kind) => {
  vi.clearAllMocks()
  const metadata = kind === "class" ? { cartToken: "id", courseId: "1" } : { cartToken: "id", kind, orderId: "1" }
  const event = { type: "checkout.session.completed", data: { object: { metadata } } } as unknown as Stripe.Event
  classPrepare.mockRejectedValue(new Error("class"))
  dessertPrepare.mockRejectedValue(new Error("dessert"))
  await expect(processStripeEvent(event)).rejects.toThrow(kind)
  expect(classPrepare).toHaveBeenCalledTimes(kind === "class" ? 1 : 0)
  expect(dessertPrepare).toHaveBeenCalledTimes(kind === "dessert" ? 1 : 0)
})

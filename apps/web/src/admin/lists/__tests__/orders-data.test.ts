import type { PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import type { Source } from "../classes-data"
import { boughtOf, keptAfterRefunds, orderedAt, refundedTotal, statusesOf, statusWordOf } from "../order-rules"
import { loadOrderPanel, loadOrders, safeReceipt, toOrderPanel, toOrderRow, toSeatLines } from "../orders-data"
import { recordWords } from "../record-words"

const req = {} as PayloadRequest

describe("order status words", () => {
  it("has its own word for a partial refund, so it never reads as a full refund", () => {
    expect(statusWordOf("partially_refunded")).toBe("partial")
    expect(statusWordOf("refunded")).toBe("refunded")
    const w = recordWords("en").orderStatus
    expect(w.partial).not.toBe(w.refunded)
    expect(w.partial).toMatch(/partial/i)
    expect(recordWords("es").orderStatus.partial).toMatch(/parcial/i)
  })
  it("reads the other statuses, and an unknown one as pending, never as paid", () => {
    expect(statusWordOf("paid")).toBe("paid")
    expect(statusWordOf("cancelled")).toBe("cancelled")
    expect(statusWordOf("pending")).toBe("pending")
    expect(statusWordOf("weird")).toBe("pending")
    expect(statusWordOf(null)).toBe("pending")
  })
  it("Refunded includes partial refunds; Paid and All do not widen", () => {
    expect(statusesOf("refunded")).toEqual(["refunded", "partially_refunded"])
    expect(statusesOf("paid")).toEqual(["paid"])
    expect(statusesOf("all")).toBeNull()
  })
})

describe("amount kept after refunds", () => {
  it("subtracts every refund", () => {
    expect(keptAfterRefunds(12000, [{ amount: 3000 }, { amount: 2000 }])).toBe(7000)
    expect(refundedTotal([{ amount: 3000 }, { amount: 2000 }])).toBe(5000)
  })
  it("is the whole total without refunds, and never below zero", () => {
    expect(keptAfterRefunds(12000, [])).toBe(12000)
    expect(keptAfterRefunds(12000, [{ amount: 12000 }])).toBe(0)
    expect(keptAfterRefunds(12000, [{ amount: 15000 }])).toBe(0)
  })
  it("ignores a refund without a usable amount", () => {
    expect(keptAfterRefunds(5000, [{ amount: null }, {}, { amount: -10 }, { amount: Number.NaN }])).toBe(5000)
  })
})

describe("the ordered date", () => {
  it("is the payment date, or the creation date when the order isn't paid", () => {
    expect(orderedAt({ paidAt: "2026-12-20T15:00:00Z", createdAt: "2026-12-19T15:00:00Z" })).toBe("2026-12-20T15:00:00Z")
    expect(orderedAt({ paidAt: null, createdAt: "2026-12-19T15:00:00Z" })).toBe("2026-12-19T15:00:00Z")
  })
})

const order = (over: Record<string, unknown> = {}) => ({
  id: 7,
  number: "CFF-000007",
  email: "buyer@example.com",
  status: "paid",
  total: 9000,
  paidAt: "2026-12-20T03:30:00Z",
  createdAt: "2026-12-20T03:00:00Z",
  customer: { id: 3, email: "buyer@example.com", firstName: "Ana", lastName: "Ruiz", phone: "514 555 0100" },
  items: [{ course: { title: "Pasta" }, session: { id: 11, startsAt: "2027-01-09T23:00:00Z" }, quantity: 2 }],
  refunds: [],
  ...over,
})

describe("order rows", () => {
  it("shows the class date and seats of an in-person order, and the Montréal day of the payment", () => {
    expect(toOrderRow(order(), 2)).toMatchObject({ name: "Ana Ruiz", bought: "Pasta", classId: 11, classDay: "2027-01-09", seats: 2, status: "paid", orderedDay: "2026-12-19" })
  })
  it("counts the seats it is given, not the quantity: an order that lost the seat race has none", () => {
    const lost = order({ status: "refunded", items: [{ course: { title: "Pasta" }, session: { id: 11, startsAt: "2027-01-09T23:00:00Z" }, quantity: 2 }] })
    expect(toOrderRow(lost, 0).seats).toBe(0)
    expect(toOrderRow(lost).seats).toBe(0)
  })
  it("names a deleted course by the description saved on the item, then a dash", () => {
    expect(toOrderRow(order({ items: [{ course: null, description: "Pasta night", quantity: 1 }] })).bought).toBe("Pasta night")
    expect(toOrderRow(order({ items: [{ course: { title: "Pasta" }, description: "Old name" }] })).bought).toBe("Pasta")
    expect(toOrderRow(order({ items: [{ course: 4, description: " " }] })).bought).toBe("—")
    expect(boughtOf([{ course: { title: "A" } }, { course: null, description: "B" }, { course: { title: "A" } }])).toBe("A, B")
    expect(boughtOf(null)).toBe("—")
  })
  it("leaves class date and seats empty for an online order", () => {
    expect(toOrderRow(order({ items: [{ course: { title: "Online" }, quantity: 1 }] }))).toMatchObject({ classId: null, classDay: null, seats: null })
  })
  it("has no name without a customer: the row falls back to the email", () => {
    const row = toOrderRow(order({ customer: null }))
    expect(row.name).toBe("")
    expect(row.email).toBe("buyer@example.com")
  })
  it("uses the creation day when the order isn't paid", () => {
    expect(toOrderRow(order({ paidAt: null, status: "pending", createdAt: "2026-12-25T20:00:00Z" })).orderedDay).toBe("2026-12-25")
  })
})

function fakeDb(docs: unknown[], totals = { all: 120, paid: 100, refunded: 20 }, seatDocs: unknown[] = []) {
  const find = vi.fn(async (args: { collection: string }) => ({ docs: args.collection === "enrollments" ? seatDocs : docs }))
  const count = vi.fn(async (a: { where?: { status?: { in: string[] } } }) => ({
    totalDocs: !a.where ? totals.all : a.where.status!.in.length === 1 ? totals.paid : totals.refunded,
  }))
  return { find, count } as unknown as Source & { find: typeof find; count: typeof count }
}

describe("loadOrders", () => {
  it("counts the three filters in the database and reads one page", async () => {
    const db = fakeDb([order()])
    const r = await loadOrders(db, req, { filter: "refunded", page: 1, lang: "en" })
    expect(r.counts).toEqual({ all: 120, paid: 100, refunded: 20 })
    expect(r.paging.total).toBe(20)
    expect(db.find).toHaveBeenCalledTimes(2) // the page of orders, then the seats of those orders
    const args = db.find.mock.calls[0]![0] as unknown as Record<string, unknown>
    expect(args).toMatchObject({ collection: "orders", where: { status: { in: ["refunded", "partially_refunded"] } }, limit: 50, page: 1, overrideAccess: false, req })
    expect(args.sort).toEqual(["-createdAt", "-id"])
  })
  it("uses the same number of queries for 1 order and for 50", async () => {
    const one = fakeDb([order()])
    const many = fakeDb(Array.from({ length: 50 }, (_, i) => order({ id: i + 1 })))
    await loadOrders(one, req, { filter: "all", page: 1, lang: "en" })
    await loadOrders(many, req, { filter: "all", page: 2, lang: "es" })
    expect(many.find.mock.calls.length).toBe(one.find.mock.calls.length)
    expect(many.count.mock.calls.length).toBe(one.count.mock.calls.length)
  })
  it("counts the real seats of each order in one query, in any state, and 0 for an order that lost the seat race", async () => {
    const inPerson = (id: number, quantity: number) => order({ id, items: [{ course: { title: "Pasta" }, session: { id: 11, startsAt: "2027-01-09T23:00:00Z" }, quantity }] })
    const db = fakeDb(
      [inPerson(1, 2), inPerson(2, 2), order({ id: 3, items: [{ course: { title: "Online" }, quantity: 1 }] })],
      undefined,
      [{ order: 1 }, { order: 1 }, { order: { id: 1 } }, { order: 99 }],
    )
    const r = await loadOrders(db, req, { filter: "all", page: 1, lang: "en" })
    expect(r.rows.map((x) => x.seats)).toEqual([3, 0, null])
    const seatCalls = db.find.mock.calls.filter((c) => (c[0] as { collection: string }).collection === "enrollments")
    expect(seatCalls).toHaveLength(1)
    expect(seatCalls[0]![0]).toMatchObject({ where: { order: { in: [1, 2] } }, overrideAccess: false, req })
  })
  it("reads no seats when the page has only online orders", async () => {
    const db = fakeDb([order({ items: [{ course: { title: "Online" }, quantity: 1 }] })])
    await loadOrders(db, req, { filter: "all", page: 1, lang: "en" })
    expect(db.find).toHaveBeenCalledTimes(1)
  })
  it("a page past the end becomes the last page, and an empty filter reads no rows", async () => {
    const db = fakeDb([order()])
    expect((await loadOrders(db, req, { filter: "paid", page: 99, lang: "en" })).paging.page).toBe(2)
    const empty = fakeDb([], { all: 0, paid: 0, refunded: 0 })
    const r = await loadOrders(empty, req, { filter: "all", page: 1, lang: "en" })
    expect(r.rows).toEqual([])
    expect(empty.find).not.toHaveBeenCalled()
  })
})

describe("order panel", () => {
  it("shows refunds with their date and the amount kept", () => {
    const p = toOrderPanel(order({ status: "partially_refunded", refunds: [{ amount: 2000, at: "2026-12-22T15:00:00Z" }, { amount: 1000, at: "2026-12-21T15:00:00Z" }] }), [])
    expect(p.status).toBe("partial")
    expect(p.refunds.map((r) => [r.amount, r.day])).toEqual([[1000, "2026-12-21"], [2000, "2026-12-22"]])
    expect(p.kept).toBe(6000)
  })
  it("links the customer and the class, and has a receipt only when there is a safe one", () => {
    expect(toOrderPanel(order(), []).customer).toMatchObject({ id: 3, name: "Ana Ruiz", phone: "514 555 0100" })
    expect(toOrderPanel(order(), []).classId).toBe(11)
    expect(toOrderPanel(order({ invoicePdfUrl: "https://pay.example.com/r.pdf" }), []).receiptUrl).toBe("https://pay.example.com/r.pdf")
    expect(toOrderPanel(order({ invoicePdfUrl: "" }), []).receiptUrl).toBe("")
    expect(safeReceipt("javascript:alert(1)")).toBe("")
    expect(safeReceipt(null)).toBe("")
  })
  it("lists the buyer first, then the guests, and says which seats are cancelled or refunded", () => {
    const lines = toSeatLines([
      { attendeeIndex: 1, attendeeName: "Guest One", status: "cancelled" },
      { attendeeIndex: 0, customer: { id: 3, firstName: "Ana", lastName: "Ruiz" }, status: "confirmed" },
      { attendeeIndex: 2, customer: { id: 4, email: "g2@example.com" }, status: "refunded" },
    ])
    expect(lines).toEqual([
      { name: "Ana Ruiz", status: "confirmed" },
      { name: "Guest One", status: "cancelled" },
      { name: "g2@example.com", status: "refunded" },
    ])
  })
  it("returns null for a missing or unreadable order, and throws for any other failure", async () => {
    const mk = (err: unknown) => ({ payload: { findByID: vi.fn().mockRejectedValue(err), find: vi.fn() } }) as unknown as PayloadRequest
    expect(await loadOrderPanel(mk({ status: 404 }), 1, "en")).toBeNull()
    expect(await loadOrderPanel(mk({ status: 403 }), 1, "en")).toBeNull()
    await expect(loadOrderPanel(mk(new Error("db down")), 1, "en")).rejects.toThrow("db down")
  })
  it("reads the order and its seats with two queries and the signed-in person's permissions", async () => {
    const findByID = vi.fn().mockResolvedValue(order())
    const find = vi.fn().mockResolvedValue({ docs: [{ attendeeIndex: 0, status: "confirmed", attendeeName: "Ana Ruiz" }] })
    const r = { payload: { findByID, find } } as unknown as PayloadRequest
    const p = await loadOrderPanel(r, 7, "en")
    expect(p?.seats).toEqual([{ name: "Ana Ruiz", status: "confirmed" }])
    expect(findByID.mock.calls[0]![0]).toMatchObject({ overrideAccess: false })
    expect(find.mock.calls[0]![0]).toMatchObject({ collection: "enrollments", where: { order: { equals: 7 } }, overrideAccess: false })
  })
})

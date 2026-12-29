import type { PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import type { Source } from "../classes-data"
import { comparePeople, filterPeople, nextClassByCustomer, waitingIds, type NextClass, type Person } from "../customer-rules"
import { groupComing, loadCustomerPanel, loadCustomers, toOrderLine, toWaitingLines, upcomingClassWhere } from "../customers-data"

const NOW = new Date("2026-12-29T15:00:00Z")
const req = {} as PayloadRequest
const cls = (id: number, startsAt: string, title = `Course ${id}`) => ({ id, startsAt, status: "scheduled", course: { title } })

const person = (id: number, email: string, name = ""): Person => ({ id, email, name })

describe("sorting customers", () => {
  it("sorts by name ignoring capitals and accents, and puts people without a name last, by email", () => {
    const people = [person(1, "z@example.com"), person(2, "b@example.com", "élodie Bernard"), person(3, "a@example.com"), person(4, "c@example.com", "Elodie Adam"), person(5, "d@example.com", "alice Zed")]
    expect(people.slice().sort(comparePeople).map((p) => p.id)).toEqual([5, 4, 2, 3, 1])
  })
})

describe("waiting matches by customer or by email ignoring capitals", () => {
  const people = [person(1, "Ana@Example.com", "Ana"), person(2, "bo@example.com", "Bo"), person(3, "cy@example.com", "Cy")]
  it("matches the linked customer", () => {
    expect([...waitingIds(people, [{ customerId: 2, email: "other@example.com" }])]).toEqual([2])
  })
  it("matches the same email in other capitals when the entry has no customer", () => {
    expect([...waitingIds(people, [{ customerId: null, email: "ana@example.com" }])]).toEqual([1])
    expect([...waitingIds(people, [{ customerId: null, email: " ANA@EXAMPLE.COM " }])]).toEqual([1])
  })
  it("matches nobody for an unknown email", () => {
    expect(waitingIds(people, [{ customerId: null, email: "x@example.com" }]).size).toBe(0)
  })
})

describe("the three customer filters", () => {
  const all = [person(1, "a@example.com", "Ana"), person(2, "b@example.com", "Bo"), person(3, "c@example.com", "Cy")]
  it("counts every filter and keeps its people", () => {
    const r = filterPeople(all, new Set([1, 3]), new Set([3]), "coming")
    expect(r.counts).toEqual({ all: 3, coming: 2, waiting: 1 })
    expect(r.rows.map((p) => p.id)).toEqual([1, 3])
    expect(filterPeople(all, new Set([1, 3]), new Set([3]), "waiting").rows.map((p) => p.id)).toEqual([3])
    expect(filterPeople(all, new Set([1, 3]), new Set([3]), "all").rows).toHaveLength(3)
  })
  it("the next class is the soonest of the confirmed seats", () => {
    const a: NextClass = { classId: 1, courseTitle: "A", startsAt: "2027-01-10T15:00:00Z", day: "2027-01-10" }
    const b: NextClass = { classId: 2, courseTitle: "B", startsAt: "2027-01-05T15:00:00Z", day: "2027-01-05" }
    expect(nextClassByCustomer([{ customerId: 1, cls: a }, { customerId: 1, cls: b }]).get(1)).toBe(b)
  })
})

describe("an order line in the customer panel", () => {
  const base = { id: 5, number: "CFF-000005", status: "paid", total: 8000, createdAt: "2025-12-29T15:00:00Z" }
  it("names a deleted course by the description saved on the item", () => {
    expect(toOrderLine({ ...base, items: [{ course: null, description: "Pasta night" }] }).bought).toBe("Pasta night")
    expect(toOrderLine({ ...base, items: [{ course: { title: "Pasta" }, description: "Old" }] }).bought).toBe("Pasta")
    expect(toOrderLine({ ...base, items: [{ course: null }] }).bought).toBe("—")
  })
  it("keeps the Montréal day of an order from another year, so the year can be shown", () => {
    expect(toOrderLine({ ...base, paidAt: "2026-01-01T03:00:00Z" }).day).toBe("2025-12-31")
  })
})

describe("the edge of upcoming", () => {
  it("starts at midnight of today in Montréal, like the Classes list, and drops cancelled and completed classes", () => {
    const from = "2026-12-29T05:00:00.000Z"
    const w = upcomingClassWhere(from)
    expect(w).toContainEqual({ "session.startsAt": { greater_than_equal: from } })
    expect(w).toContainEqual({ "session.status": { not_equals: "cancelled" } })
    expect(w).toContainEqual({ "session.status": { not_equals: "completed" } })
  })
})

/** A fake database that answers by collection. */
function fake(opts: { seats?: unknown[]; entries?: unknown[]; customers?: unknown[]; orders?: unknown[] }) {
  const find = vi.fn(async (a: { collection: string }) => {
    const docs = a.collection === "enrollments" ? opts.seats : a.collection === "waitlist-entries" ? opts.entries : a.collection === "customers" ? opts.customers : opts.orders
    return { docs: docs ?? [], totalDocs: (docs ?? []).length }
  })
  return { find, count: vi.fn() } as unknown as Source & { find: typeof find }
}

describe("loadCustomers", () => {
  const customers = [
    { id: 1, email: "ana@example.com", firstName: "Ana", lastName: "Ruiz", phone: "514 555 0100" },
    { id: 2, email: "guest@example.com" },
    { id: 3, email: "Wait@Example.com", firstName: "Wen" },
  ]
  const seats = [
    { customer: 1, session: cls(11, "2027-01-09T23:00:00Z") },
    { customer: 2, session: cls(12, "2027-01-05T23:00:00Z", "Bread") },
  ]
  const entries = [{ customer: null, email: "wait@example.com", status: "waiting", session: 13 }]

  it("a guest with a seat and no order is coming, and has zero orders", async () => {
    const r = await loadCustomers(fake({ seats, entries, customers, orders: [{ customer: 1 }, { customer: 1 }] }), req, { filter: "coming", page: 1, lang: "en", now: NOW })
    expect(r.counts).toEqual({ all: 3, coming: 2, waiting: 1 })
    expect(r.rows.map((c) => [c.id, c.orders, c.next?.courseTitle])).toEqual([
      [1, 2, "Course 11"],
      [2, 0, "Bread"],
    ])
  })
  it("Waiting finds a person by the same email in other capitals", async () => {
    const r = await loadCustomers(fake({ seats, entries, customers }), req, { filter: "waiting", page: 1, lang: "en", now: NOW })
    expect(r.rows.map((c) => c.id)).toEqual([3])
  })
  it("All sorts by name, with the unnamed customer last", async () => {
    const r = await loadCustomers(fake({ seats, entries, customers }), req, { filter: "all", page: 1, lang: "en", now: NOW })
    expect(r.rows.map((c) => c.id)).toEqual([1, 3, 2])
  })
  it("uses the same number of queries for 3 customers and for 300, and reads with the person's permissions", async () => {
    const many = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, email: `p${i}@example.com`, firstName: `N${i}` }))
    const small = fake({ seats, entries, customers })
    const big = fake({ seats, entries, customers: many })
    await loadCustomers(small, req, { filter: "all", page: 1, lang: "en", now: NOW })
    const r = await loadCustomers(big, req, { filter: "all", page: 2, lang: "en", now: NOW })
    expect(big.find.mock.calls.length).toBe(small.find.mock.calls.length)
    expect(r.rows).toHaveLength(50)
    expect(r.paging).toMatchObject({ page: 2, pages: 6, total: 300 })
    for (const [args] of big.find.mock.calls) expect(args).toMatchObject({ overrideAccess: false, req })
  })
  it("asks the database for seats from the start of today", async () => {
    const db = fake({ customers })
    await loadCustomers(db, req, { filter: "all", page: 1, lang: "en", now: NOW })
    const seatQuery = db.find.mock.calls.map(([a]) => a as unknown as { collection: string; where: { and: unknown[] } }).find((a) => a.collection === "enrollments")!
    expect(seatQuery.where.and).toContainEqual({ "session.startsAt": { greater_than_equal: "2026-12-29T05:00:00.000Z" } })
    expect(seatQuery.where.and).toContainEqual({ status: { equals: "confirmed" } })
  })
})

describe("customer panel", () => {
  const mk = (over: { doc?: unknown; seats?: unknown[]; entries?: unknown[]; orders?: unknown[]; total?: number } = {}) => {
    const find = vi.fn(async (a: { collection: string }) => {
      if (a.collection === "enrollments") return { docs: over.seats ?? [] }
      if (a.collection === "waitlist-entries") return { docs: over.entries ?? [] }
      return { docs: over.orders ?? [], totalDocs: over.total ?? (over.orders ?? []).length }
    })
    const findByID = vi.fn().mockResolvedValue(over.doc ?? { id: 5, email: "Guest@Example.com" })
    return { payload: { find, findByID } } as unknown as PayloadRequest & { payload: { find: typeof find; findByID: typeof findByID } }
  }
  it("shows a guest with a seat and no order: the class, and no orders", async () => {
    const r = mk({ seats: [{ session: cls(12, "2027-01-05T23:00:00Z", "Bread") }] })
    const p = await loadCustomerPanel(r, 5, "en", NOW)
    expect(p?.coming).toMatchObject([{ courseTitle: "Bread", seats: 1, day: "2027-01-05" }])
    expect(p?.orders).toEqual([])
    expect(p?.orderCount).toBe(0)
  })
  it("matches waiting entries by customer or by the lowercase email", async () => {
    const r = mk({ entries: [{ status: "notified", session: cls(13, "2027-01-08T23:00:00Z") }] })
    const p = await loadCustomerPanel(r, 5, "en", NOW)
    expect(p?.waiting).toMatchObject([{ classId: 13, status: "notified" }])
    const q = r.payload.find.mock.calls.map(([a]) => a as unknown as { collection: string; where: { and: { or?: unknown[] }[] } }).find((a) => a.collection === "waitlist-entries")!
    expect(q.where.and.find((c) => c.or)!.or).toEqual([{ customer: { equals: 5 } }, { email: { equals: "guest@example.com" } }])
  })
  it("shows the latest 20 orders with the full count, and each refund", async () => {
    const orders = [{ id: 9, number: "CFF-000009", status: "partially_refunded", total: 9000, createdAt: "2026-12-20T15:00:00Z", paidAt: "2026-12-20T15:00:00Z", items: [{ course: { title: "Pasta" } }], refunds: [{ amount: 2500 }] }]
    const r = mk({ orders, total: 35 })
    const p = await loadCustomerPanel(r, 5, "en", NOW)
    expect(p?.orderCount).toBe(35)
    expect(p?.orders[0]).toMatchObject({ number: "CFF-000009", status: "partial", refunded: 2500, kept: 6500, bought: "Pasta" })
    const q = r.payload.find.mock.calls.map(([a]) => a as unknown as { collection: string; limit?: number; sort?: string[] }).find((a) => a.collection === "orders")!
    expect(q.limit).toBe(20)
    expect(q.sort).toEqual(["-createdAt", "-id"])
  })
  it("is null for a missing customer, and throws for any other failure", async () => {
    const gone = mk()
    gone.payload.findByID.mockRejectedValue({ status: 404 })
    expect(await loadCustomerPanel(gone, 5, "en", NOW)).toBeNull()
    const down = mk()
    down.payload.findByID.mockRejectedValue(new Error("db down"))
    await expect(loadCustomerPanel(down, 5, "en", NOW)).rejects.toThrow("db down")
  })
  it("groups two seats in one class into one line, soonest class first", () => {
    const lines = groupComing([{ session: cls(2, "2027-01-09T15:00:00Z") }, { session: cls(1, "2027-01-02T15:00:00Z") }, { session: cls(2, "2027-01-09T15:00:00Z") }] as never)
    expect(lines.map((l) => [l.classId, l.seats])).toEqual([[1, 1], [2, 2]])
    expect(toWaitingLines([{ status: "waiting", session: 4 }])).toEqual([])
  })
})

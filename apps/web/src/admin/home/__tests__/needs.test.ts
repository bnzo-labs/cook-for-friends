import { describe, expect, it, vi } from "vitest"
import type { PayloadRequest } from "payload"

import type { Finder } from "../calendar-data"
import { condenseNeeds, fetchNeeds, isPendingRefund, refundedFor, type NeedItem } from "../needs"

const req = { payload: { db: { drizzle: { execute: async () => ({ rows: [{ id: 1 }] }) } } } } as unknown as PayloadRequest
const now = new Date("2027-01-12T15:00:00Z")

type Query = { collection: string; where?: Record<string, unknown> }

function source(data: Record<string, object[] | Error>, total = 0) {
  const find = vi.fn(async ({ collection }: Query) => {
    const rows = data[collection] ?? []
    if (rows instanceof Error) throw rows
    return { docs: rows, totalDocs: collection === "comments" ? total : rows.length }
  })
  return { find: find as unknown as Finder["find"] } as Finder
}

describe("isPendingRefund", () => {
  const base = { status: "cancelled", cancellationOutcome: "refund", cancellationAmount: 5000, refundedAmount: 0 }
  it("is true for a cancelled seat owed a refund that was never recorded", () => {
    expect(isPendingRefund(base)).toBe(true)
    expect(isPendingRefund({ ...base, cancellationAmount: null })).toBe(true)
  })
  it.each([
    { status: "confirmed" }, { cancellationOutcome: "credit" }, { refundedAmount: 5000 }, { cancellationAmount: 0 },
  ])("is false for %j", (change) => {
    expect(isPendingRefund({ ...base, ...change })).toBe(false)
  })
})

describe("refundedFor", () => {
  it("adds only the refunds linked to that seat", () => {
    const order = { refunds: [{ amount: 100, enrollment: 7 }, { amount: 50, enrollment: { id: 7 } }, { amount: 900, enrollment: 8 }, { amount: 5 }] }
    expect(refundedFor(order, 7)).toBe(150)
    expect(refundedFor(7, 7)).toBe(0)
  })
})

describe("condenseNeeds", () => {
  const w = (classId: number, startsAt: string): NeedItem => ({ kind: "waitlist", classId, courseTitle: "C", startsAt, waiting: 1, free: 1 })
  const stripe = (courseId: number): NeedItem => ({ kind: "stripe", courseId, title: `T${courseId}` })
  const refund = (enrollmentId: number): NeedItem => ({ kind: "refund", enrollmentId, orderNumber: "A" })

  it("keeps one course or one refund by name", () => {
    expect(condenseNeeds([stripe(1), refund(2)]).map((i) => i.kind)).toEqual(["refund", "stripe"])
  })
  it("turns several courses or refunds into one counted line each", () => {
    const items = condenseNeeds([refund(1), refund(2), stripe(1), stripe(2), stripe(3)])
    expect(items).toEqual([{ kind: "refunds", count: 2 }, { kind: "stripes", count: 3 }])
  })
  it("gives three classes with people waiting a line each, soonest first, and one line for the rest", () => {
    const items = condenseNeeds([
      w(5, "2027-02-05T20:00:00Z"), w(1, "2027-01-15T20:00:00Z"), w(4, "2027-02-01T20:00:00Z"),
      w(2, "2027-01-20T20:00:00Z"), w(3, "2027-01-25T20:00:00Z"),
    ])
    expect(items.map((i) => (i.kind === "waitlist" ? i.classId : i.kind))).toEqual([1, 2, 3, "waitlistRest"])
    expect(items[3]).toEqual({ kind: "waitlistRest", count: 2 })
  })
  it("never grows past a screen with many failed courses", () => {
    const many = Array.from({ length: 40 }, (_, i) => stripe(i))
    expect(condenseNeeds(many)).toHaveLength(1)
  })
})

describe("fetchNeeds", () => {
  it("restricts reads to outstanding refunds and upcoming scheduled waitlists", async () => {
    const payload = source({})
    await fetchNeeds(payload, req, "en", now)
    expect(payload.find).toHaveBeenCalledWith(expect.objectContaining({
      collection: "waitlist-entries",
      where: {
        status: { equals: "waiting" },
        "session.startsAt": { greater_than_equal: now.toISOString() },
        "session.status": { equals: "scheduled" },
      },
    }))
    expect(payload.find).toHaveBeenCalledWith(expect.objectContaining({
      collection: "enrollments",
      where: { and: expect.arrayContaining([{ id: { in: [1] } }]) },
      overrideAccess: false,
    }))
  })

  it("is empty when nothing applies", async () => {
    expect(await fetchNeeds(source({}), req, "es", now)).toEqual({ items: [], failed: false })
  })

  it("lists refunds first, then classes with free seats and people waiting, then courses, then comments", async () => {
    const payload = source({
      enrollments: [
        // refund pending
        { id: 1, status: "cancelled", cancellationOutcome: "refund", cancellationAmount: 5000, order: { number: "A-1", refunds: [] } },
        // refund recorded: not pending
        { id: 2, status: "cancelled", cancellationOutcome: "refund", cancellationAmount: 5000, order: { number: "A-2", refunds: [{ amount: 5000, enrollment: 2 }] } },
        // seats of the class below (selected as confirmed): two taken
        { session: 10 }, { session: 10 },
      ],
      "waitlist-entries": [{ session: 10 }, { session: 10 }, { session: 11 }, { session: 12 }],
      sessions: [
        { id: 12, startsAt: "2027-01-20T23:00:00Z", capacity: 8, status: "scheduled", course: { title: "Later" } },
        { id: 10, startsAt: "2027-01-15T23:00:00Z", capacity: 8, status: "scheduled", course: { title: "Soon" } },
        { id: 11, startsAt: "2027-01-16T23:00:00Z", capacity: 2, status: "scheduled", course: { title: "Full" } },
      ],
      "seat-holds": [{ session: 11, quantity: 2 }],
      courses: [{ id: 4, title: "Broken price" }],
    }, 3)
    const { items } = await fetchNeeds(payload, req, "en", now)
    expect(items.map((i) => i.kind)).toEqual(["refund", "waitlist", "waitlist", "stripe", "comments"])
    expect(items[0]).toMatchObject({ enrollmentId: 1, orderNumber: "A-1" })
    expect(items[4]).toEqual({ kind: "comments", count: 3 })
  })

  it("leaves out a source that fails, keeps the rest, and says it failed", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    const payload = source({ courses: new Error("boom"), comments: [] }, 2)
    expect(await fetchNeeds(payload, req, "es", now)).toEqual({ items: [{ kind: "comments", count: 2 }], failed: true })
    spy.mockRestore()
  })

  it("asks only for published courses with a failed sync", async () => {
    const payload = source({})
    await fetchNeeds(payload, req, "es", now)
    const call = (payload.find as unknown as { mock: { calls: Query[][] } }).mock.calls.map((c) => c[0]).find((q) => q?.collection === "courses")
    expect(JSON.stringify(call?.where)).toContain("published")
    expect(JSON.stringify(call?.where)).toContain("error")
  })
})

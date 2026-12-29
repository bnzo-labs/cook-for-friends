import type { PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import { loadClassList, type Source } from "../classes-data"
import { sortWaiting, toWaitlistRow, loadWaitlist, type WaitlistRow } from "../waitlist-data"

const NOW = new Date("2026-12-29T15:00:00Z")
const req = {} as PayloadRequest

function session(id: number, startsAt: string, capacity = 8, status = "scheduled") {
  return { id, startsAt, capacity, status, course: { title: `Course ${id}` } }
}

/** A fake database: `sessions`, `enrollments` and `waitlist-entries` as plain arrays. */
function fake(opts: { upcoming: ReturnType<typeof session>[]; confirmed: Record<number, number>; waiting?: Record<number, number>; past?: number; cancelled?: number }) {
  const find = vi.fn(async (args: { collection: string; sort?: string }) => {
    if (args.collection === "sessions") return { docs: args.sort === "startsAt" ? opts.upcoming : [session(90, "2026-11-01T15:00:00Z", 8, "completed")], totalDocs: 1 }
    if (args.collection === "enrollments") {
      return { docs: Object.entries(opts.confirmed).flatMap(([id, n]) => Array.from({ length: n }, () => ({ session: Number(id) }))) }
    }
    return { docs: Object.entries(opts.waiting ?? {}).flatMap(([id, n]) => Array.from({ length: n }, () => ({ session: Number(id) }))) }
  })
  const count = vi.fn(async (args: { where?: { status?: unknown } }) => ({
    totalDocs: JSON.stringify(args.where).includes("cancelled") && !JSON.stringify(args.where).includes("not_equals") ? (opts.cancelled ?? 0) : (opts.past ?? 0),
  }))
  return { find, count } as unknown as Source & { find: typeof find; count: typeof count }
}

describe("loadClassList", () => {
  const upcoming = [session(1, "2027-01-02T15:00:00Z"), session(2, "2027-01-03T15:00:00Z"), session(3, "2027-01-04T15:00:00Z")]
  it("counts every filter and sorts soonest first", async () => {
    const db = fake({ upcoming, confirmed: { 1: 6, 2: 1, 3: 2 }, waiting: { 3: 2 }, past: 7, cancelled: 2 })
    const r = await loadClassList(db, req, { filter: "upcoming", page: 1, lang: "en", now: NOW })
    expect(r.rows.map((x) => x.id)).toEqual([1, 2, 3])
    expect(r.counts).toEqual({ upcoming: 3, slow: 2, waiting: 1, past: 7, cancelled: 2 })
    expect(r.rows[0]).toMatchObject({ confirmed: 6, left: 2, status: "open" })
  })
  it("slow keeps classes under half and pages all of them", async () => {
    const db = fake({ upcoming, confirmed: { 1: 6, 2: 1, 3: 2 } })
    const r = await loadClassList(db, req, { filter: "slow", page: 1, lang: "es", now: NOW })
    expect(r.rows.map((x) => x.id)).toEqual([2, 3])
    expect(r.paging.total).toBe(2)
  })
  it("uses the same number of queries for 3 classes and for 300", async () => {
    const many = Array.from({ length: 300 }, (_, i) => session(i + 1, "2027-02-01T15:00:00Z"))
    const small = fake({ upcoming, confirmed: { 1: 1 } })
    const big = fake({ upcoming: many, confirmed: { 1: 1 } })
    await loadClassList(small, req, { filter: "upcoming", page: 1, lang: "en", now: NOW })
    await loadClassList(big, req, { filter: "upcoming", page: 2, lang: "en", now: NOW })
    expect(big.find.mock.calls.length).toBe(small.find.mock.calls.length)
    expect(big.count.mock.calls.length).toBe(small.count.mock.calls.length)
  })
  it("a class marked completed today is past, not upcoming", async () => {
    const db = fake({ upcoming, confirmed: {} })
    await loadClassList(db, req, { filter: "past", page: 1, lang: "en", now: NOW })
    const wheres = db.find.mock.calls.map(([a]) => a as unknown as { collection: string; where: { and: unknown[] } }).filter((a) => a.collection === "sessions").map((a) => a.where.and)
    expect(wheres[0]).toContainEqual({ status: { not_equals: "completed" } })
    expect(wheres[1]).toContainEqual({ or: expect.arrayContaining([{ status: { equals: "completed" } }]) })
  })
  it("reads with the signed-in person's permissions", async () => {
    const db = fake({ upcoming, confirmed: {} })
    await loadClassList(db, req, { filter: "past", page: 1, lang: "en", now: NOW })
    for (const [args] of db.find.mock.calls) expect(args).toMatchObject({ overrideAccess: false, req })
  })
})

describe("waitlist rows", () => {
  const entry = (id: number, startsAt: string, customer: unknown = null) => ({
    id,
    email: `p${id}@example.com`,
    status: "waiting" as const,
    createdAt: "2026-12-20T03:00:00Z",
    session: session(id, startsAt) as never,
    customer: customer as never,
  })
  it("uses the name when there is one, and the Montréal day", () => {
    const named = toWaitlistRow(entry(1, "2027-01-02T15:00:00Z", { firstName: "Ana", lastName: "Ruiz" }), new Map([[1, 3]]))
    expect(named).toMatchObject({ name: "Ana Ruiz", left: 5, since: "2026-12-19" })
    expect(toWaitlistRow(entry(2, "2027-01-02T15:00:00Z"), new Map())?.name).toBe("")
  })
  it("sorts by class date and keeps entry order inside a class", () => {
    const r = (id: number, startsAt: string): WaitlistRow => ({ id, email: "", name: "", classId: id, courseTitle: "", startsAt, day: "", since: "", left: 0, status: "waiting" })
    expect(sortWaiting([r(1, "2027-01-09T15:00:00Z"), r(2, "2027-01-02T15:00:00Z"), r(3, "2027-01-09T15:00:00Z")]).map((x) => x.id)).toEqual([2, 1, 3])
  })
  it("loads with a fixed number of queries", async () => {
    const find = vi.fn(async (a: { collection: string }) => (a.collection === "enrollments" ? { docs: [] } : { docs: [entry(1, "2027-01-02T15:00:00Z")] }))
    const count = vi.fn(async () => ({ totalDocs: 1 }))
    const r = await loadWaitlist({ find, count } as unknown as Source, req, { filter: "waiting", page: 1, lang: "en", now: NOW })
    expect(r.rows).toHaveLength(1)
    expect(find).toHaveBeenCalledTimes(2)
    expect(count).toHaveBeenCalledTimes(3)
  })
})

import { expect, it } from "vitest"
import { rank, classFilter, type Candidate } from "./search-rules"

const person: Candidate = {
  kind: "customers",
  id: 1,
  title: "Hélène Côté",
  detail: "test@example.com",
  phone: "(514) 555-0123",
  address: "/1",
}
const order: Candidate = { kind: "orders", id: 2, title: "CFF-005514", detail: "Pie", extra: "Pie", address: "/2" }

it("requires all words and prefers word starts, ignoring accents and case", () => {
  const rows = [{ ...person, title: "Xhelene Cote", id: 3 }, person]
  expect(rank("helene COTE", rows)[0]?.rows.map((r) => r.id)).toEqual([1, 3])
  expect(rank("helene missing", rows)).toEqual([])
  expect(rank("example", rows)[0]?.total).toBe(2)
})

it("matches phone digits and order suffixes without exposing search fields", () => {
  for (const q of ["5145550123", "514 555 0123"]) {
    const row = rank(q, [person])[0]?.rows[0]
    expect(row?.id).toBe(1)
    expect(row).not.toHaveProperty("phone")
  }
  expect(rank("#514", [person, order]).map((g) => g.kind)).toEqual(["orders", "customers"])
  expect(rank("cff-005514 pie", [order])).toHaveLength(1)
})

it("counts beyond six and orders classes around the local day boundary", () => {
  const now = new Date("2026-01-04T12:00Z")
  const classes = [1, 5, 3, 4, 2, 6, 7].map((id) => {
    const startsAt = `2026-01-0${id}T12:00Z`
    return { ...person, kind: "classes" as const, id, startsAt, past: classFilter(startsAt, "scheduled", now) === "past" }
  })
  const group = rank("cote", classes)[0]!
  expect(group.total).toBe(7)
  expect(group.rows.map((r) => r.id)).toEqual([4, 5, 6, 7, 3, 2])
  expect(classFilter(now.toISOString(), "completed", now)).toBe("past")
  expect(classFilter(now.toISOString(), "cancelled", now)).toBe("cancelled")
})

it.each(["514 555 0123", "5145550123", "(514) 555-0123", "+15145550123"])("matches stored phone %s", (phone) => {
  for (const query of ["514-555-0123", "(514) 555-0123", "514.555.0123", "+1 514 555 0123", "555-0123", "Côté 555-0123"]) {
    expect(rank(query, [{ ...person, phone }]), query).toHaveLength(1)
  }
})

it("handles surname punctuation without breaking email or order identifiers", () => {
  for (const query of ["Côté, Hélène", "test@example.com", "cote 514"]) expect(rank(query, [person])).toHaveLength(1)
  expect(rank("CFF-005514", [order])).toHaveLength(1)
  expect(rank("missing 514", [person])).toEqual([])
})

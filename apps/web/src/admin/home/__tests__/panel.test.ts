import { describe, expect, it } from "vitest"

import type { AttendeeRow } from "@/modules/commerce"

import { isNotFound, parseClassId, toComing } from "../panel-data"

describe("parseClassId", () => {
  it.each([["12", 12], [["7", "8"], 7]])("reads %j", (raw, id) => {
    expect(parseClassId(raw)).toBe(id)
  })
  it.each([undefined, "", "0", "-3", "1.5", "abc", "12abc", "1".repeat(20)])("ignores %j", (raw) => {
    expect(parseClassId(raw)).toBeNull()
  })
})

describe("isNotFound", () => {
  it("is true for a missing or unreadable class", () => {
    expect(isNotFound({ status: 404 })).toBe(true)
    expect(isNotFound({ name: "NotFound" })).toBe(true)
    expect(isNotFound({ status: 403 })).toBe(true)
  })
  it("is false for any other failure, so a load error never reads as 'not found'", () => {
    expect(isNotFound(new Error("connection reset"))).toBe(false)
    expect(isNotFound({ status: 500 })).toBe(false)
    expect(isNotFound(null)).toBe(false)
  })
})

describe("toComing", () => {
  const row = (extra: Partial<AttendeeRow>): AttendeeRow => ({
    enrollmentId: 1, attendeeIndex: 0, isBuyer: true, firstName: "Ana", lastName: "Ruiz", email: "ana@example.com",
    bookedBy: { name: "", email: "" }, orderNumber: "A-1", enrollmentStatus: "confirmed", attendance: "unknown",
    paidAt: "2027-01-01T00:00:00Z", locale: "fr", ...extra,
  })

  it("keeps confirmed seats only, with phone and dietary notes when there are any", () => {
    const people = toComing([
      row({ phone: "514 555 0100", dietaryNotes: "No nuts" }),
      row({ enrollmentStatus: "cancelled", email: "gone@example.com" }),
      row({ enrollmentStatus: "refunded", email: "refunded@example.com" }),
      row({ enrollmentId: 9, attendance: "absent", firstName: "", lastName: "", email: "only@example.com" }),
    ])
    expect(people).toEqual([
      { enrollmentId: 1, attendance: "unknown", name: "Ana Ruiz", email: "ana@example.com", phone: "514 555 0100", dietary: "No nuts" },
      { enrollmentId: 9, attendance: "absent", name: "only@example.com", email: "only@example.com", phone: "", dietary: "" },
    ])
  })
})

import { describe, expect, it } from "vitest"

import type { AttendeeRow } from "@/modules/commerce"

import { parseClassId, toComing } from "../panel-data"

describe("parseClassId", () => {
  it.each([["12", 12], [["7", "8"], 7]])("reads %j", (raw, id) => {
    expect(parseClassId(raw)).toBe(id)
  })
  it.each([undefined, "", "0", "-3", "1.5", "abc", "12abc", "1".repeat(20)])("ignores %j", (raw) => {
    expect(parseClassId(raw)).toBeNull()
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
      row({ firstName: "", lastName: "", email: "only@example.com" }),
    ])
    expect(people).toEqual([
      { name: "Ana Ruiz", email: "ana@example.com", phone: "514 555 0100", dietary: "No nuts" },
      { name: "only@example.com", email: "only@example.com", phone: "", dietary: "" },
    ])
  })
})

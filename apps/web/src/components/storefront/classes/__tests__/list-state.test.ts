import { describe, expect, it } from "vitest"
import type { ClassRowData } from "../class-rows"
import { INITIAL_LIST_STATE, listReducer, liveRows, sheetEdge } from "../list-state"

const row = (id: string, seatsLeft = 5): ClassRowData => ({
  sessionId: id,
  courseId: 1,
  courseSlug: "c",
  courseTitle: "C",
  startsAt: "2027-01-05T23:30:00Z",
  endsAt: "2027-01-06T02:30:00Z",
  seatsLeft,
  sameDay: false,
  price: { amount: 6500, currency: "cad" },
  place: { name: null, address: null, city: null, mapsUrl: null },
  href: `/cart?session=${id}`,
})

describe("listReducer", () => {
  it("choosing a row opens its sheet and marks it", () => {
    const s = listReducer(INITIAL_LIST_STATE, { type: "choose", id: "7", beside: false })
    expect(s.chosenId).toBe("7")
  })
  it("choosing another row moves the sheet and forgets a 'just full' notice", () => {
    let s = listReducer(INITIAL_LIST_STATE, { type: "choose", id: "7", beside: true })
    s = listReducer(s, { type: "seats", id: "7", left: 0 })
    expect(s.justFull).toBe("7")
    s = listReducer(s, { type: "choose", id: "8", beside: true })
    expect(s).toMatchObject({ chosenId: "8", justFull: null })
  })
  it("a second tap closes the sheet under the row, and keeps it open beside the list", () => {
    const open = listReducer(INITIAL_LIST_STATE, { type: "choose", id: "7", beside: false })
    expect(listReducer(open, { type: "choose", id: "7", beside: false }).chosenId).toBeNull()
    expect(listReducer(open, { type: "choose", id: "7", beside: true }).chosenId).toBe("7")
  })
  it("close empties the choice", () => {
    const open = listReducer(INITIAL_LIST_STATE, { type: "choose", id: "7", beside: true })
    expect(listReducer(open, { type: "close" }).chosenId).toBeNull()
  })
  it("the number of places is kept from one class to the next", () => {
    let s = listReducer(INITIAL_LIST_STATE, { type: "wanted", quantity: 3 })
    s = listReducer(s, { type: "choose", id: "9", beside: true })
    expect(s.wanted).toBe(3)
  })
  it("places never go below 1", () => {
    expect(listReducer(INITIAL_LIST_STATE, { type: "wanted", quantity: 0 }).wanted).toBe(1)
  })
  it("fewer places left are remembered; none left marks the class as just full", () => {
    const some = listReducer(INITIAL_LIST_STATE, { type: "seats", id: "7", left: 2 })
    expect(some).toMatchObject({ seats: { "7": 2 }, justFull: null })
    const none = listReducer(some, { type: "seats", id: "7", left: 0 })
    expect(none).toMatchObject({ seats: { "7": 0 }, justFull: "7" })
  })
})

describe("liveRows", () => {
  it("lowers the places of a row checkout said are fewer", () => {
    const rows = liveRows([row("1", 5), row("2", 5)], { "1": 2 })
    expect(rows.map((r) => r.seatsLeft)).toEqual([2, 5])
  })
  it("never raises them", () => {
    expect(liveRows([row("1", 2)], { "1": 9 })[0]?.seatsLeft).toBe(2)
  })
  it("leaves the input alone", () => {
    const input = [row("1", 5)]
    liveRows(input, { "1": 0 })
    expect(input[0]?.seatsLeft).toBe(5)
  })
})

describe("sheetEdge", () => {
  const rows = [row("1"), row("2"), row("3")]
  it("is square at the top and bottom of the list", () => {
    expect(sheetEdge(rows, "1")).toBe("top")
    expect(sheetEdge(rows, "3")).toBe("bottom")
    expect(sheetEdge(rows, "2")).toBeUndefined()
    expect(sheetEdge(rows, null)).toBeUndefined()
  })
})

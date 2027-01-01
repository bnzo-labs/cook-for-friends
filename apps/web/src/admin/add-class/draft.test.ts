import { describe, expect, it } from "vitest"
import { clearDraft, draftKey, parseDraft, readDraft, writeDraft } from "./draft"
import { blank } from "./rules"

const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) }
}

describe("add class draft", () => {
  it("has one key per user", () => {
    expect(draftKey(1)).not.toBe(draftKey("2"))
  })

  it("keeps what was written and clears it", () => {
    const store = memory()
    const draft = { ...blank, date: "2027-01-15", start: "7:4", notes: "Apron", level: "advanced" }
    writeDraft("k", draft, store)
    expect(readDraft("k", store)).toEqual(draft)
    clearDraft("k", store)
    expect(readDraft("k", store)).toBeNull()
  })

  it("ignores anything that does not fit", () => {
    expect(parseDraft(null)).toBeNull()
    expect(parseDraft("not json")).toBeNull()
    expect(parseDraft("[]")).toBeNull()
    expect(parseDraft("null")).toBeNull()
    expect(parseDraft(JSON.stringify({ ...blank, date: 5 }))).toBeNull()
    expect(parseDraft(JSON.stringify({ date: "2027-01-15" }))).toBeNull()
    expect(parseDraft(JSON.stringify({ ...blank, date: "2027-01-15", level: "expert" }))).toBeNull()
    expect(parseDraft(JSON.stringify(blank))).toBeNull()
  })

  it("drops unknown fields", () => {
    expect(parseDraft(JSON.stringify({ ...blank, city: "Québec", extra: "x" }))).toEqual({ ...blank, city: "Québec" })
  })

  it("works without storage", () => {
    expect(readDraft("k", null)).toBeNull()
    expect(() => writeDraft("k", blank, null)).not.toThrow()
    const broken = { getItem: () => { throw new Error("no") }, setItem: () => { throw new Error("no") }, removeItem: () => { throw new Error("no") } }
    expect(readDraft("k", broken)).toBeNull()
    expect(() => writeDraft("k", blank, broken)).not.toThrow()
    expect(() => clearDraft("k", broken)).not.toThrow()
  })
})

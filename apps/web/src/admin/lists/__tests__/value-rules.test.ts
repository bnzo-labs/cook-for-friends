import { expect, it } from "vitest"

import { Lessons } from "../../../modules/catalog/collections/lessons"
import { Comments } from "../../../modules/learning/collections/comments"
import { DEFAULT_STATUS, discountText, dollars, hasAnyWhere, queryWithStatus, statusChoice } from "../native-rules"

it("writes money and discounts for a person", () => {
  expect(dollars(11000, "No price")).toBe("$110.00")
  expect(dollars(123456, "No price")).toBe("$1,234.56")
  expect(dollars(null, "No price")).toBe("No price")
  expect(dollars(0, "No price")).toBe("$0.00")
  expect(discountText("amount", 11000)).toBe("$110.00")
  expect(discountText("percent", 10)).toBe("10%")
  expect(discountText("percent", undefined)).toBe("—")
})

it("reads the status filter from the address", () => {
  expect(statusChoice({})).toEqual({ kind: "none" })
  expect(statusChoice({ "where[status][equals]": "pending" })).toEqual({ kind: "value", value: "pending" })
  expect(statusChoice({ "where[status][exists]": "true" })).toEqual({ kind: "all" })
  expect(statusChoice({ where: { status: { equals: "draft" } } })).toEqual({ kind: "value", value: "draft" })
  expect(hasAnyWhere({ sort: "title" })).toBe(false)
  expect(hasAnyWhere({ "where[or][0][status][equals]": "x" })).toBe(true)
})

it("opens Comments on the waiting ones and keeps the rest of the address", () => {
  expect(DEFAULT_STATUS.comments).toBe("pending")
  const q = new URLSearchParams(queryWithStatus({ sort: "-createdAt", page: "3", limit: "25" }, "status", "pending"))
  expect(q.get("where[status][equals]")).toBe("pending")
  expect(q.get("sort")).toBe("-createdAt")
  expect(q.get("page")).toBeNull()
})

type Node = { name?: string; label?: unknown; options?: { value: string; label: unknown }[]; fields?: Node[]; admin?: { hidden?: boolean } }
const walk = (fields: Node[], out: Node[] = []): Node[] => {
  for (const f of fields) {
    out.push(f)
    if (f.fields) walk(f.fields, out)
  }
  return out
}
const inAll = (l: unknown) => !!l && typeof l === "object" && ["fr", "en", "es"].every((k) => typeof (l as Record<string, unknown>)[k] === "string")

it("gives Lessons and Comments every label, choice and note in French, English and Spanish", () => {
  // Provider ids are internal (set by the video module), not shown to staff as words.
  const internal = ["provider", "assetId", "playbackId", "durationSec", "uploadId"]
  const shown = (fields: Node[]) => walk(fields).filter((f) => f.name && !internal.includes(f.name) && !f.admin?.hidden)
  for (const f of [...shown(Lessons.fields as Node[]), ...shown(Comments.fields as Node[])]) {
    expect(inAll(f.label), `${f.name}: label`).toBe(true)
    for (const o of f.options ?? []) expect(inAll(o.label), `${f.name}.${o.value}`).toBe(true)
  }
  expect(inAll(Comments.admin?.description)).toBe(true)
})

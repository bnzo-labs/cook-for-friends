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
  expect(statusChoice({ "where[status][exists]": "false" })).toEqual({ kind: "none" })
  expect(statusChoice({ where: { status: { exists: false } } })).toEqual({ kind: "none" })
  expect(statusChoice({ where: { status: { equals: "draft" } } })).toEqual({ kind: "value", value: "draft" })
  // Payload's own Filters menu nests the condition.
  expect(statusChoice({ "where[or][0][and][0][status][equals]": "approved" })).toEqual({ kind: "value", value: "approved" })
  expect(statusChoice({ "where[and][0][status][equals]": "draft" })).toEqual({ kind: "value", value: "draft" })
  expect(statusChoice({ where: { or: [{ and: [{ status: { equals: "draft" } }] }] } })).toEqual({ kind: "value", value: "draft" })
  // Any other condition, alone or next to the status, marks no tab.
  expect(statusChoice({ "where[or][0][and][0][title][like]": "x" })).toEqual({ kind: "none" })
  expect(statusChoice({ "where[or][0][and][0][status][equals]": "draft", "where[or][0][and][1][title][like]": "x" })).toEqual({ kind: "none" })
  expect(statusChoice({ "where[or][0][and][0][status][not_equals]": "draft" })).toEqual({ kind: "none" })
  // The link from "Needs you".
  expect(statusChoice({ "where[and][0][status][equals]": "published", "where[and][1][stripeSyncStatus][equals]": "error" })).toEqual({ kind: "none" })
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
const internalVideoFields = ["provider", "assetId", "playbackId", "durationSec", "uploadId"]
const inAll =(l: unknown) => !!l && typeof l === "object" && ["fr", "en", "es"].every((k) => typeof (l as Record<string, unknown>)[k] === "string")

it("gives Lessons and Comments every label, choice and note in French, English and Spanish", () => {
  // Provider ids are internal (set by the video module), not shown to staff as words.
  const internal = internalVideoFields
  const shown = (fields: Node[]) => walk(fields).filter((f) => f.name && !internal.includes(f.name) && !f.admin?.hidden)
  for (const f of [...shown(Lessons.fields as Node[]), ...shown(Comments.fields as Node[])]) {
    expect(inAll(f.label), `${f.name}: label`).toBe(true)
    for (const o of f.options ?? []) expect(inAll(o.label), `${f.name}.${o.value}`).toBe(true)
  }
  expect(inAll(Comments.admin?.description)).toBe(true)
})

it("keeps the video module's internal ids out of Columns and Filters", () => {
  const video = (Lessons.fields as (Node & { type?: string })[]).find((f) => f.name === "video")
  for (const name of internalVideoFields) {
    const f = video?.fields?.find((x) => x.name === name) as { admin?: { disableListColumn?: boolean; disableListFilter?: boolean } } | undefined
    expect(f?.admin?.disableListColumn, `${name}: column`).toBe(true)
    expect(f?.admin?.disableListFilter, `${name}: filter`).toBe(true)
  }
})

it("gives Comments a createdAt exactly like Payload's own, with our label and cell", () => {
  const f = (Comments.fields as unknown as { name?: string; type?: string; index?: boolean; label?: unknown; admin?: Record<string, unknown> }[]).find((x) => x.name === "createdAt")
  expect(f).toMatchObject({ type: "date", index: true, admin: { disableBulkEdit: true, hidden: true } })
  expect(inAll(f?.label)).toBe(true)
})

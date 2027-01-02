import type { Field } from "payload"

import type { Lang } from "../frame/strings"

/** True when any field, at any depth (rows, tabs, groups, arrays, blocks), holds translated text. */
export function hasLocalizedFields(fields: readonly Field[] | undefined): boolean {
  return (fields ?? []).some((field) => {
    if ("localized" in field && field.localized) return true
    if (field.type === "tabs") return field.tabs.some((tab) => ("localized" in tab && tab.localized) || hasLocalizedFields(tab.fields))
    if (field.type === "blocks") return field.blocks.some((b) => hasLocalizedFields(b.fields))
    return "fields" in field ? hasLocalizedFields(field.fields) : false
  })
}

/** "Add course", "Añadir curso": the main button names the thing. */
export function addLabel(lang: Lang, singular: string): string {
  const noun = singular.toLocaleLowerCase(lang)
  return lang === "en" ? `Add ${noun}` : `Añadir ${noun}`
}

export type StatusChoice = { kind: "all" } | { kind: "value"; value: string } | { kind: "none" }

type Params = Record<string, unknown> | undefined

/** True when the address already carries any filter (ours or Payload's own Filters menu). */
export function hasAnyWhere(params: Params): boolean {
  return Object.keys(params ?? {}).some((k) => k === "where" || k.startsWith("where["))
}

type Leaf = { field: string; op: string; value: unknown }

const STRUCTURE = /^(and|or|\d+)$/

/** Every condition of the address, however deep Payload's Filters menu nested it (`where[or][0][and][0][status][equals]`). */
function conditionsOf(params: Params): Leaf[] {
  const out: Leaf[] = []
  const fromObject = (node: unknown, field: string | null): void => {
    if (node === null || typeof node !== "object") return
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (STRUCTURE.test(k)) fromObject(v, field)
      else if (field === null) fromObject(v, k)
      else if (v !== null && typeof v === "object") fromObject(v, `${field}.${k}`)
      else out.push({ field, op: k, value: v })
    }
  }
  for (const [key, value] of Object.entries(params ?? {})) {
    if (key === "where") {
      fromObject(value, null)
      continue
    }
    if (!key.startsWith("where[")) continue
    const path = [...key.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1] ?? "").filter((p) => !STRUCTURE.test(p))
    const op = path.pop() ?? ""
    out.push({ field: path.join("."), op, value })
  }
  return out
}

/**
 * What the address says about the status filter. Only an address that holds exactly one condition,
 * and that condition is on `field`, counts: one status, or "all" (written out). Any other filter,
 * alone or next to the status, is "none", so no tab is marked.
 */
export function statusChoice(params: Params, field = "status"): StatusChoice {
  const all = conditionsOf(params)
  const only = all.length === 1 ? all[0]! : null
  if (!only || only.field !== field) return { kind: "none" }
  if (only.op === "equals" && typeof only.value === "string" && only.value) return { kind: "value", value: only.value }
  if (only.op === "exists" && (only.value === true || only.value === "true")) return { kind: "all" }
  return { kind: "none" }
}

/** The query of a list opened on one status, keeping what else is in it (search, sort, limit). */
export function queryWithStatus(params: Params, field: string, value: string): string {
  const out = new URLSearchParams()
  for (const [k, v] of Object.entries(params ?? {})) {
    if (typeof v === "string" && k !== "page") out.set(k, v)
  }
  out.set(`where[${field}][equals]`, value)
  return out.toString()
}

/** Lists that open on one status instead of "All": the one that waits for a person. */
export const DEFAULT_STATUS: Record<string, string> = { comments: "pending" }

/** Cents as "$110.00" (same in every language, like the prices in Orders); `missing` when there is no number. */
export function dollars(cents: unknown, missing: string): string {
  if (typeof cents !== "number" || !Number.isFinite(cents)) return missing
  const n = new Intl.NumberFormat("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(cents) / 100)
  return `${cents < 0 ? "-" : ""}$${n}`
}

/** A discount: "10%" for a percent code, "$110.00" for an amount code. */
export function discountText(kind: unknown, value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—"
  if (kind === "percent") return `${value}%`
  return dollars(value, "—")
}

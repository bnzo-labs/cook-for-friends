import { describe, expect, it } from "vitest"

import fr from "@/i18n/messages/fr.json"
import en from "@/i18n/messages/en.json"
import { parseRefusal } from "../errors"
import { fitDimensions, photoBudget } from "../shrink-photo"

describe("parseRefusal", () => {
  it("maps each detail to its field", () => {
    const r = parseRefusal(
      {
        ok: false,
        error: {
          messageKey: "quotes.errors.invalid",
          details: [
            { path: "email", messageKey: "quotes.errors.email" },
            { path: "eventDate", messageKey: "quotes.errors.date" },
            { path: "eventTypeOther", messageKey: "quotes.errors.other" },
          ],
        },
      },
      400,
    )
    expect(r.fields).toEqual({ email: "email", eventDate: "date", eventTypeOther: "other" })
    expect(r.general).toBeNull()
  })

  it("ignores unknown keys and paths", () => {
    const r = parseRefusal(
      { error: { messageKey: "quotes.errors.nope", details: [{ path: "x", messageKey: "quotes.errors.name" }] } },
      400,
    )
    expect(r).toEqual({ fields: {}, general: null })
  })

  it("uses form-level messages for closed, size and throttling", () => {
    expect(parseRefusal({ error: { messageKey: "quotes.errors.closed" } }, 403).general).toBe("closed")
    expect(parseRefusal(null, 413).general).toBe("size")
    expect(parseRefusal({ error: { messageKey: "quotes.errors.limited" } }, 429).general).toBe("limited")
  })

  it("every key the server can send exists in both catalogues", () => {
    for (const key of ["name", "phone", "email", "eventType", "eventTypeOther", "guests", "idea", "other", "date", "count", "image", "closed", "size", "limited", "invalid"]) {
      expect(fr.quotes.errors).toHaveProperty(key)
      expect(en.quotes.errors).toHaveProperty(key)
    }
  })
})

describe("photo shrinking", () => {
  it("scales the longest side down and keeps the ratio", () => {
    expect(fitDimensions(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitDimensions(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 })
  })
  it("never enlarges", () => {
    expect(fitDimensions(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
  it("keeps all photos under the 4 MiB request limit", () => {
    for (const n of [1, 3, 5]) expect(photoBudget(n) * n).toBeLessThan(4 * 1024 * 1024)
  })
})

describe("form messages", () => {
  const flat = (o: Record<string, unknown>, p = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) => (typeof v === "object" && v ? flat(v as Record<string, unknown>, p + k + ".") : [p + k]))
  it("FR and EN have the same quotes keys", () => {
    expect(flat(fr.quotes).sort()).toEqual(flat(en.quotes).sort())
  })
})

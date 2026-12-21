import { describe, expect, it } from "vitest"
import { paramsForLocale } from "../locale-slugs"

const slugs = { fr: "pain-au-levain", en: "sourdough-bread" }

describe("paramsForLocale", () => {
  it("swaps the slug for the target locale on a course detail page", () => {
    const params = { locale: "fr", slug: "pain-au-levain" }
    expect(paramsForLocale(params, slugs, "en")).toEqual({ locale: "fr", slug: "sourdough-bread" })
    expect(paramsForLocale({ slug: "sourdough-bread" }, slugs, "fr")).toEqual({ slug: "pain-au-levain" })
  })

  it("keeps params unchanged when the page registered no slugs", () => {
    const params = { locale: "fr" }
    expect(paramsForLocale(params, null, "en")).toBe(params)
  })

  it("keeps params unchanged when the route has no slug param", () => {
    const params = { locale: "fr" }
    expect(paramsForLocale(params, slugs, "en")).toBe(params)
  })
})

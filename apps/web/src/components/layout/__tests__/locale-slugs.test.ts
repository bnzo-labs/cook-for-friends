import { describe, expect, it } from "vitest"
import { paramsForLocale } from "../locale-slugs"

const slugs = { fr: "pain-au-levain", en: "sourdough-bread" }

describe("paramsForLocale", () => {
  it("swaps the slug for the target locale on a course detail page", () => {
    const params = { locale: "fr", slug: "pain-au-levain" }
    expect(paramsForLocale(params, slugs, "en")).toEqual({ locale: "fr", slug: "sourdough-bread" })
    expect(paramsForLocale({ slug: "sourdough-bread" }, slugs, "fr")).toEqual({ slug: "pain-au-levain" })
  })

  it("translates catch-all segments in both directions", () => {
    const paths = { fr: "infos/page", en: "about" }
    const fr = { slug: ["infos", "page"] }
    const en = { slug: ["about"] }
    expect(paramsForLocale(fr, paths, "en")).toEqual(en)
    expect(paramsForLocale(en, paths, "fr")).toEqual(fr)
  })

  it("uses home for missing CMS translations and preserves detail routes", () => {
    expect(paramsForLocale({ slug: ["page"] }, null, "en")).toEqual({ slug: [] })
    const missing = { fr: "page", en: "" }
    expect(paramsForLocale({ slug: ["page"] }, missing, "en")).toEqual({ slug: [] })
    expect(paramsForLocale({ slug: "page" }, missing, "en")).toEqual({ slug: "page" })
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

import { describe, expect, it } from "vitest"

import { buildMenu, HIDDEN_SLUGS, isCurrent, phoneTabs, type Entity } from "../menu-model"

const collections = [
  "sessions", "waitlist-entries", "courses", "lessons", "comments", "orders", "customers", "discount-codes",
  "pages", "media", "enrollments", "materials", "users", "entitlements",
  "products", "desserts", "dessert-flavours", "dessert-orders", "cake-requests", "cake-request-photos",
]
const globals = ["site-settings", "cancellation-policy", "dessert-settings", "cake-form-settings"]
const everything: Entity[] = [
  ...collections.map((slug): Entity => ({ kind: "collection", slug, label: slug })),
  ...globals.map((slug): Entity => ({ kind: "global", slug, label: slug })),
]
const base = { lang: "en" as const, adminRoute: "/admin", entities: everything, canRead: () => true }
const labels = (groups: { items: { label: string }[] }[]) => groups.map((g) => g.items.map((i) => i.label))

describe("buildMenu", () => {
  it("shows the groups in the agreed order", () => {
    const { groups } = buildMenu(base)
    expect(groups.map((g) => g.label)).toEqual([null, "Teaching", "Selling", "Website"])
    expect(labels(groups)).toEqual([
      ["Home"],
      ["Classes", "Waitlist", "Courses", "Lessons", "Comments"],
      ["Orders", "Customers", "Discount codes", "Revenue"],
      ["Pages", "Images", "Site settings", "Cancellation policy"],
    ])
  })

  it("speaks Spanish when asked", () => {
    expect(labels(buildMenu({ ...base, lang: "es" }).groups)[0]).toEqual(["Inicio"])
  })

  it("links to the right screens", () => {
    const items = buildMenu(base).groups.flatMap((g) => g.items)
    const href = (id: string) => items.find((i) => i.id === id)?.href
    expect(href("home")).toBe("/admin")
    expect(href("classes")).toBe("/admin/collections/sessions")
    expect(href("images")).toBe("/admin/collections/media")
    expect(href("revenue")).toBe("/admin/revenue")
    expect(href("site-settings")).toBe("/admin/globals/site-settings")
  })

  it("puts every other visible entity under More, and never cakes, desserts or products", () => {
    const { more } = buildMenu(base)
    expect(more.map((m) => m.label)).toEqual(["enrollments", "entitlements", "materials", "users"])
    for (const slug of HIDDEN_SLUGS) expect(more.some((m) => m.href.endsWith(`/${slug}`))).toBe(false)
  })

  it("keeps every old entry reachable apart from cakes, desserts and products", () => {
    const menu = buildMenu(base)
    const reachable = new Set([...menu.groups.flatMap((g) => g.items), ...menu.more].map((i) => i.href.split("/").pop()))
    for (const e of everything) {
      if (HIDDEN_SLUGS.has(e.slug)) continue
      expect(reachable.has(e.slug), e.slug).toBe(true)
    }
  })

  it("leaves out what the person cannot read", () => {
    const staff = buildMenu({ ...base, canRead: (_k, slug) => !["discount-codes", "users", "cancellation-policy", "orders"].includes(slug) })
    const all = [...staff.groups.flatMap((g) => g.items), ...staff.more].map((i) => i.href)
    expect(all.some((h) => /discount-codes|users|cancellation-policy|collections\/orders|revenue/.test(h))).toBe(false)
    expect(all).toContain("/admin/collections/customers")
  })

  it("leaves out entities that are not visible", () => {
    const menu = buildMenu({ ...base, entities: everything.filter((e) => e.slug !== "comments") })
    expect(menu.groups[1]?.items.map((i) => i.id)).not.toContain("comments")
  })

  it("drops a group with nothing to show", () => {
    const menu = buildMenu({ ...base, entities: everything.filter((e) => e.kind === "collection" && e.slug === "customers") })
    expect(menu.groups.map((g) => g.id)).toEqual(["home", "selling"])
  })
})

describe("phoneTabs", () => {
  it("is Home, Classes, Orders, Customers, More", () => {
    const tabs = phoneTabs(buildMenu(base), "en", "/admin")
    expect(tabs.map((t) => t.label)).toEqual(["Home", "Classes", "Orders", "Customers", "More"])
    expect(tabs[4]?.href).toBe("/admin/more")
  })
})

describe("isCurrent", () => {
  const classes = { id: "classes", href: "/admin/collections/sessions", label: "Classes" }
  const home = { id: "home", href: "/admin", label: "Home", exact: true }
  it("matches the screen and what is under it, but not a neighbour", () => {
    expect(isCurrent(classes, "/admin/collections/sessions")).toBe(true)
    expect(isCurrent(classes, "/admin/collections/sessions/12")).toBe(true)
    expect(isCurrent(classes, "/admin/collections/sessions-archive")).toBe(false)
    expect(isCurrent(home, "/admin")).toBe(true)
    expect(isCurrent(home, "/admin/")).toBe(true)
    expect(isCurrent(home, "/admin/revenue")).toBe(false)
  })
})

/**
 * What the menu shows, decided from what the signed-in person can see and read.
 * Pure: the Nav, the "More" screen and the tests all use it.
 */
import { strings, type Lang } from "./strings"

export type MenuItem = { id: string; href: string; label: string; exact?: boolean }
export type MenuGroup = { id: string; label: string | null; items: MenuItem[] }
export type Menu = { groups: MenuGroup[]; more: MenuItem[] }

export type Entity = { kind: "collection" | "global"; slug: string; label: string }

/** Cakes, desserts and products are hidden from the menu while the classes launch. */
export const HIDDEN_SLUGS: ReadonlySet<string> = new Set([
  "products",
  "desserts",
  "dessert-flavours",
  "dessert-orders",
  "dessert-settings",
  "cake-requests",
  "cake-request-photos",
  "cake-form-settings",
])

type Slot = { id: string; kind: "collection" | "global" | "revenue"; slug: string; text: keyof ReturnType<typeof strings> }

const LAYOUT: { id: string; label: keyof ReturnType<typeof strings> | null; slots: Slot[] }[] = [
  {
    id: "teaching",
    label: "teaching",
    slots: [
      { id: "classes", kind: "collection", slug: "sessions", text: "classes" },
      { id: "waitlist", kind: "collection", slug: "waitlist-entries", text: "waitlist" },
      { id: "courses", kind: "collection", slug: "courses", text: "courses" },
      { id: "lessons", kind: "collection", slug: "lessons", text: "lessons" },
      { id: "comments", kind: "collection", slug: "comments", text: "comments" },
    ],
  },
  {
    id: "selling",
    label: "selling",
    slots: [
      { id: "orders", kind: "collection", slug: "orders", text: "orders" },
      { id: "customers", kind: "collection", slug: "customers", text: "customers" },
      { id: "discount-codes", kind: "collection", slug: "discount-codes", text: "discountCodes" },
      { id: "revenue", kind: "revenue", slug: "orders", text: "revenue" },
    ],
  },
  {
    id: "website",
    label: "website",
    slots: [
      { id: "pages", kind: "collection", slug: "pages", text: "pages" },
      { id: "images", kind: "collection", slug: "media", text: "images" },
      { id: "site-settings", kind: "global", slug: "site-settings", text: "siteSettings" },
      { id: "cancellation-policy", kind: "global", slug: "cancellation-policy", text: "cancellationPolicy" },
    ],
  },
]

export type MenuInput = {
  lang: Lang
  adminRoute: string
  /** Collections and globals the person can see (Payload's `visibleEntities`), with their labels. */
  entities: Entity[]
  /** Read permission per entity, as Payload reports it. */
  canRead: (kind: "collection" | "global", slug: string) => boolean
}

export const hrefOf = (adminRoute: string, kind: "collection" | "global", slug: string) =>
  `${adminRoute}/${kind === "collection" ? "collections" : "globals"}/${slug}`

export function buildMenu({ lang, adminRoute, entities, canRead }: MenuInput): Menu {
  const t = strings(lang)
  const open = entities.filter((e) => canRead(e.kind, e.slug))
  const has = (kind: "collection" | "global", slug: string) => open.some((e) => e.kind === kind && e.slug === slug)
  const used = new Set<string>()

  const groups: MenuGroup[] = [
    { id: "home", label: null, items: [{ id: "home", href: adminRoute, label: t.home, exact: true }] },
  ]
  for (const layout of LAYOUT) {
    const items: MenuItem[] = []
    for (const slot of layout.slots) {
      if (slot.kind === "revenue") {
        if (has("collection", slot.slug)) items.push({ id: slot.id, href: `${adminRoute}/revenue`, label: t[slot.text] as string })
        continue
      }
      used.add(`${slot.kind}:${slot.slug}`)
      if (has(slot.kind, slot.slug)) {
        items.push({ id: slot.id, href: hrefOf(adminRoute, slot.kind, slot.slug), label: t[slot.text] as string })
      }
    }
    if (items.length) groups.push({ id: layout.id, label: layout.label ? (t[layout.label] as string) : null, items })
  }

  const collator = new Intl.Collator(lang === "en" ? "en" : "es", { sensitivity: "base" })
  const more = open
    .filter((e) => !used.has(`${e.kind}:${e.slug}`) && !HIDDEN_SLUGS.has(e.slug))
    .map((e) => ({ id: `${e.kind}-${e.slug}`, href: hrefOf(adminRoute, e.kind, e.slug), label: e.label }))
    .sort((a, b) => collator.compare(a.label, b.label))

  return { groups, more }
}

/** The five places in the phone's bottom bar. */
export function phoneTabs(menu: Menu, lang: Lang, adminRoute: string): MenuItem[] {
  const t = strings(lang)
  const all = menu.groups.flatMap((g) => g.items)
  const pick = (id: string) => all.find((i) => i.id === id)
  return [
    pick("home"),
    pick("classes"),
    pick("orders"),
    pick("customers"),
    { id: "more", href: `${adminRoute}/more`, label: t.more },
  ].filter((i): i is MenuItem => Boolean(i))
}

/** Which item is the current screen. `more` is current on every screen that has no tab of its own. */
export function isCurrent(item: MenuItem, pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/"
  if (item.exact) return path === item.href
  return path === item.href || path.startsWith(`${item.href}/`)
}

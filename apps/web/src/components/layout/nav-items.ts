/**
 * Primary navigation. `labelKey` is a key under the `layout.nav` namespace.
 * Hrefs are locale-less (next-intl adds the prefix). Translated pathnames
 * (/cours vs /courses) come from `routing.ts`.
 */
export type NavItem =
  | { kind: "route"; labelKey: "courses" | "products" | "account"; href: "/courses" | "/products" | "/account" }
  | { kind: "online"; labelKey: "online" }
  | { kind: "anchor"; labelKey: "contact"; id: string }

/** Id of the footer block that holds the address; "Contact" scrolls to it from every page. */
export const CONTACT_ID = "contact"

/**
 * Classes, Online (only while an online course is published), Products (only with the shop on),
 * Contact, My account. Nothing mentions online classes when none is published.
 */
export function navItems(shop: boolean, online: boolean): NavItem[] {
  return [
    { kind: "route", labelKey: "courses", href: "/courses" },
    ...(online ? [{ kind: "online", labelKey: "online" } as const] : []),
    ...(shop ? [{ kind: "route", labelKey: "products", href: "/products" } as const] : []),
    { kind: "anchor", labelKey: "contact", id: CONTACT_ID },
    { kind: "route", labelKey: "account", href: "/account" },
  ]
}

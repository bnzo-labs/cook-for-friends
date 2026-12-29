import { afterEach, expect, it, vi } from "vitest"
import { navItems } from "@/components/layout/nav-items"

// Each case imports every collection again, which takes about 5 s (the default limit) on a busy CI machine.
vi.setConfig({ testTimeout: 30_000 })

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function loadShop(value?: string) {
  vi.stubEnv("NEXT_PUBLIC_SKIP_ENV_VALIDATION", "1")
  vi.stubEnv("SHOP_ENABLED", value)
  return import("./shop")
}

it.each([undefined, "", "0", "true", "01", "1 ", "1"])("checks the exact switch value %s", async (value) => {
  const { isShopEnabled } = await loadShop(value)
  expect(isShopEnabled()).toBe(value === "1")
})

it("recognizes localized and internal paths without matching unrelated pages", async () => {
  const { isShopPath } = await loadShop()
  for (const path of ["/fr/produits/a", "/fr/products", "/desserts/cart", "/en/%63akes/quote", "/fr/gateaux/soumission"]) {
    expect(isShopPath(path)).toBe(true)
  }
  for (const path of ["/en/cart", "/fr/produits-locaux", "/en/courses/desserts", "/fr/compte"]) {
    expect(isShopPath(path)).toBe(false)
  }
})

it.each([false, true])("sets public and admin navigation for shop=%s", async (enabled) => {
  const { isShopEnabled } = await loadShop(enabled ? "1" : undefined)
  const link = (item: ReturnType<typeof navItems>[number]) =>
    item.kind === "route" ? item.href : item.kind === "anchor" ? `#${item.id}` : item.labelKey
  const links = navItems(isShopEnabled(), false).map(link)
  expect(links).toEqual(
    enabled ? ["/courses", "/products", "#contact", "/account"] : ["/courses", "#contact", "/account"],
  )
  // Online shows only while an online course is published.
  expect(navItems(isShopEnabled(), true).map(link)).toContain("online")
  expect(links).not.toContain("online")

  const { catalogCollections } = await import("@/modules/catalog")
  const { dessertsCollections, dessertsGlobals } = await import("@/modules/desserts")
  const { quotesCollections, quotesGlobals } = await import("@/modules/quotes")
  const configs = [
    ...catalogCollections, ...dessertsCollections, ...dessertsGlobals, ...quotesCollections, ...quotesGlobals,
  ]
  for (const slug of [
    "products", "desserts", "dessert-flavours", "dessert-orders", "dessert-settings",
    "cake-requests", "cake-request-photos", "cake-form-settings",
  ]) {
    expect(configs.find((config) => config.slug === slug)?.admin?.hidden, slug).toBe(!enabled)
  }
})

it.each([false, true])("routes shop requests through the proxy for shop=%s", async (enabled) => {
  await loadShop(enabled ? "1" : undefined)
  const { NextRequest } = await import("next/server")
  const { default: proxy } = await import("@/proxy")
  const answer = (path: string) => proxy(new NextRequest("https://example.org" + path))
  const status = (path: string) => answer(path).status
  for (const path of ["/fr/produits", "/en/products/item", "/fr/desserts/panier", "/en/cakes/quote"]) {
    expect(status(path), path).toBe(enabled ? 200 : 404)
  }
  if (!enabled) {
    // Hidden addresses keep their address: a rewrite to the localized not-found page, never a redirect.
    const rewrite = (path: string) => answer(path).headers.get("x-middleware-rewrite")
    expect(rewrite("/fr/produits")).toBe("https://example.org/fr/__not-found__")
    expect(rewrite("/en/cakes/quote")).toBe("https://example.org/en/__not-found__")
    expect(rewrite("/products/item")).toBe("https://example.org/fr/__not-found__")
    expect(answer("/fr/produits").headers.get("location")).toBeNull()
    // The page needs its language too: the rewrite doesn't pass through next-intl's middleware.
    expect(answer("/en/cakes/quote").headers.get("x-middleware-request-x-next-intl-locale")).toBe("en")
    expect(answer("/fr/produits").headers.get("x-middleware-request-x-next-intl-locale")).toBe("fr")
  }
  for (const path of ["/fr/panier", "/en/cart", "/fr/connexion", "/en/account"]) {
    expect(status(path), path).toBe(200)
  }
})

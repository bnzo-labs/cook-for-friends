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
  const links = navItems(isShopEnabled()).map((item) => item.href)
  expect(links).toEqual(enabled ? ["/courses", "/products", "/account"] : ["/courses", "/account"])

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
  const status = (path: string) => proxy(new NextRequest("https://example.org" + path)).status
  for (const path of ["/fr/produits", "/en/products/item", "/fr/desserts/panier", "/en/cakes/quote"]) {
    expect(status(path), path).toBe(enabled ? 200 : 404)
  }
  for (const path of ["/fr/panier", "/en/cart", "/fr/connexion", "/en/account"]) {
    expect(status(path), path).toBe(200)
  }
})

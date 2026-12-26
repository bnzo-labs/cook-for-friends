import { test, expect, type Page, type TestInfo } from "./fixtures"
import AxeBuilder from "@axe-core/playwright"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import en from "../src/i18n/messages/en.json"
import fr from "../src/i18n/messages/fr.json"
import { getTestPayload, uid } from "../test/integration"

/**
 * W5-14 dessert pages and cart (FR + EN). Needs the CI database: the seed has one dessert,
 * Marquesa, in two flavours at $35 with ordering on. The "off" test flips the setting and
 * restores it. CI runs one worker, so tests never overlap. Don't enable `fullyParallel` here.
 * Screenshots (list, detail, filled cart, empty cart at 390 and 1440 px) are attached to the
 * Playwright report and, with W514_SCREENSHOTS=1, written to e2e/__screenshots__/w5-14.
 */

type Loc = "fr" | "en"
const BASE: Record<Loc, string> = { fr: "/fr/desserts", en: "/en/desserts" }
const CART: Record<Loc, string> = { fr: "/fr/desserts/panier", en: "/en/desserts/cart" }
const MESSAGES = { fr, en }
const STORAGE_KEY = "cff.dessert-cart.v1"
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]
const WIDTHS = [390, 1440]
const SHOT_DIR = path.join(process.cwd(), "e2e", "__screenshots__", "w5-14")

async function capture(page: Page, info: TestInfo, label: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    const result = await new AxeBuilder({ page }).withTags(TAGS).analyze()
    const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    expect(bad.map((v) => `${v.id}: ${v.nodes[0]?.html}`), `axe ${label} @${width}`).toEqual([])
    const body = await page.screenshot({ fullPage: true })
    await info.attach(`${label}-${width}`, { body, contentType: "image/png" })
    if (process.env.W514_SCREENSHOTS === "1") {
      await mkdir(SHOT_DIR, { recursive: true })
      await writeFile(path.join(SHOT_DIR, `${label}-${width}.png`), body)
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 })
}

async function noSidewaysScroll(page: Page, label: string) {
  await page.setViewportSize({ width: 320, height: 800 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `sideways scroll at 320 px on ${label}`).toBeLessThanOrEqual(0)
  await page.setViewportSize({ width: 1280, height: 900 })
}

const stored = (page: Page) => page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)
const store = (page: Page, value: string) =>
  page.evaluate(([key, v]) => window.localStorage.setItem(key!, v!), [STORAGE_KEY, value])

/** Adds one unit of a flavour on the detail page. */
async function addFlavour(page: Page, locale: Loc, flavour: RegExp) {
  await page.getByRole("radio", { name: flavour }).check()
  await page.getByRole("button", { name: MESSAGES[locale].storefront.desserts.add }).click()
}

for (const locale of ["fr", "en"] as const) {
  const m = MESSAGES[locale].storefront.desserts
  const chocolate = locale === "fr" ? /Chocolat/ : /Chocolate/
  const passion = locale === "fr" ? /Fruit de la passion/ : /Passion fruit/

  test.describe(`dessert pages and cart ${locale}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(BASE[locale])
      await page.evaluate(() => window.localStorage.clear())
    })

    test("list and detail show the dessert, price, dates and a cart link", async ({ page }, info) => {
      await page.goto(BASE[locale])
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(m.heading)
      const card = page.locator("[data-dessert-card='marquesa']")
      await expect(card).toContainText("Marquesa")
      await expect(card).toContainText("35")
      await expect(page.locator("[data-earliest]")).toContainText(locale === "fr" ? "Cueillette dès le" : "Pickup from")
      await expect(page.locator("[data-dessert-cart-link]")).toBeVisible()
      await noSidewaysScroll(page, `${locale} list`)
      await capture(page, info, `${locale}-list`)

      await card.click()
      await expect(page).toHaveURL(new RegExp(`${BASE[locale]}/marquesa$`))
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Marquesa")
      await expect(page.getByRole("radio")).toHaveCount(2)
      await expect(page.locator("[data-earliest]")).toBeVisible()
      await expect(page.locator("[data-dessert-cart-link]")).toBeVisible()
      await noSidewaysScroll(page, `${locale} detail`)
      await capture(page, info, `${locale}-detail`)
    })

    test("two flavours make two lines that survive a reload and a language switch", async ({ page }, info) => {
      await page.goto(`${BASE[locale]}/marquesa`)
      await addFlavour(page, locale, chocolate)
      await expect(page.locator("[data-add-status]")).toContainText("Marquesa")
      await addFlavour(page, locale, passion)
      await expect(page.locator("[data-dessert-cart-count]")).toHaveText("2")
      await expect(page.locator("[data-dessert-cart-link]")).toHaveAttribute("aria-label", /2/)

      // Only ids, quantity and a name are kept in the browser. No price.
      const raw = await stored(page)
      expect(raw).not.toMatch(/price|3500/)
      expect(Object.keys(JSON.parse(raw!).lines[0]).sort()).toEqual(["dessertId", "name", "quantity", "variantId"])

      await page.locator("[data-dessert-cart-link]").click()
      await expect(page).toHaveURL(new RegExp(`${CART[locale]}$`))
      const lines = page.locator("[data-cart-line]")
      await expect(lines).toHaveCount(2)
      await expect(page.locator("[data-subtotal]")).toContainText("70")
      await expect(page.getByText(m.taxes_note)).toBeVisible()
      await expect(page.locator("[data-earliest]")).toBeVisible()
      await expect(page.getByRole("button", { name: /pay|payer|checkout/i })).toHaveCount(0)
      await expect(page.locator("[data-cart-checkout]")).toHaveAttribute("data-can-continue", "true")
      await noSidewaysScroll(page, `${locale} cart`)
      await capture(page, info, `${locale}-cart`)

      await page.reload()
      await expect(lines).toHaveCount(2)

      // Language switch: same cart, names in the other language.
      const other: Loc = locale === "fr" ? "en" : "fr"
      await page.goto(CART[other])
      await expect(page.locator("[data-cart-line]")).toHaveCount(2)
      await expect(page.locator("[data-cart-line]").first()).toContainText(other === "fr" ? "Chocolat" : "Chocolate")
      await expect(page.locator("[data-subtotal]")).toContainText("70")
    })

    test("adding again raises the quantity and quantities can be changed and lines removed", async ({ page }) => {
      await page.goto(`${BASE[locale]}/marquesa`)
      await addFlavour(page, locale, chocolate)
      await addFlavour(page, locale, chocolate)
      await addFlavour(page, locale, passion)
      await page.goto(CART[locale])
      const lines = page.locator("[data-cart-line]")
      await expect(lines).toHaveCount(2)
      await expect(lines.first().locator("[data-qty]")).toContainText("2")
      await expect(page.locator("[data-subtotal]")).toContainText("105")

      await lines.first().getByRole("button", { name: m.qty_increase.replace("{name}", "") }).click()
      await expect(lines.first().locator("[data-qty]")).toContainText("3")
      await expect(page.locator("[data-subtotal]")).toContainText("140")
      await expect(page.locator("[data-cart-status]")).not.toBeEmpty()

      // Removing a line keeps focus inside the page: it moves to the next line's button.
      await lines.first().locator("[data-remove]").click()
      await expect(lines).toHaveCount(1)
      await expect(lines.first().locator("[data-remove]")).toBeFocused()
      await lines.first().locator("[data-remove]").click()
      await expect(page.locator("[data-cart-empty]")).toBeVisible()
      await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
    })

    test("limits: 99 per variant and 30 lines, each with a message", async ({ page }) => {
      await page.goto(`${BASE[locale]}/marquesa`)
      await page.getByLabel(m.quantity, { exact: true }).fill("100")
      await page.getByRole("button", { name: m.add }).click()
      await expect(page.locator("[data-add-to-cart]").getByRole("alert")).toContainText("99")
      expect(await stored(page)).toBeNull()

      await page.getByLabel(m.quantity, { exact: true }).fill("99")
      await page.getByRole("button", { name: m.add }).click()
      await page.getByLabel(m.quantity, { exact: true }).fill("5")
      await page.getByRole("button", { name: m.add }).click()
      await expect(page.locator("[data-add-status]")).toContainText("99")
      expect(JSON.parse((await stored(page))!).lines[0].quantity).toBe(99)

      const full = Array.from({ length: 30 }, (_, i) => ({ dessertId: 999999, variantId: `old-${i}`, quantity: 1, name: `Old ${i}` }))
      await store(page, JSON.stringify({ v: 1, lines: full }))
      await page.reload()
      await page.getByRole("button", { name: m.add }).click()
      await expect(page.locator("[data-add-to-cart]").getByRole("alert")).toContainText("30")
      expect(JSON.parse((await stored(page))!).lines).toHaveLength(30)
    })

    test("damaged stored data gives an empty cart, not an error", async ({ page }, info) => {
      for (const bad of ["{oops", "[]", JSON.stringify({ v: 1, lines: [{ dessertId: "x" }] }), JSON.stringify({ v: 7, lines: [] })]) {
        await store(page, bad)
        await page.goto(CART[locale])
        await expect(page.locator("[data-cart-empty]")).toBeVisible()
        await expect(page.locator("[data-dessert-cart-count]")).toHaveText("0")
      }
      await expect(page.getByRole("link", { name: m.browse })).toBeVisible()
      await noSidewaysScroll(page, `${locale} empty cart`)
      await capture(page, info, `${locale}-cart-empty`)
    })

    test("an unavailable line is named, left out of the total and blocks continuing until removed", async ({ page }) => {
      await page.goto(`${BASE[locale]}/marquesa`)
      await addFlavour(page, locale, chocolate)
      const lines = JSON.parse((await stored(page))!).lines
      lines.push({ dessertId: 999999, variantId: "gone", quantity: 2, name: "Gone cake · Vanilla" })
      await store(page, JSON.stringify({ v: 1, lines }))
      await page.goto(CART[locale])

      const gone = page.locator("[data-unavailable]")
      await expect(gone).toContainText("Gone cake · Vanilla")
      await expect(gone).toContainText(m.unavailable_badge)
      await expect(page.locator("[data-subtotal]")).toContainText("35")
      await expect(page.locator("[data-subtotal]")).not.toContainText("70")
      await expect(page.locator("[data-blocked]")).toBeVisible()
      await expect(page.locator("[data-cart-checkout]")).toHaveAttribute("data-can-continue", "false")

      await gone.locator("[data-remove]").click()
      await expect(page.locator("[data-blocked]")).toHaveCount(0)
      await expect(page.locator("[data-cart-checkout]")).toHaveAttribute("data-can-continue", "true")
    })
  })
}

test.describe("slugs", () => {
  test("another language's slug redirects, an unknown slug is a 404", async ({ page }) => {
    const payload = await getTestPayload()
    const flavour = (await payload.find({ collection: "dessert-flavours", limit: 1, depth: 0 })).docs[0]
    expect(flavour, "seeded flavour").toBeTruthy()
    const key = uid()
    const frSlug = `gateau-${key}`
    const enSlug = `cake-${key}`
    const created = await payload.create({
      collection: "desserts",
      locale: "fr",
      data: {
        title: "Gâteau test",
        slug: frSlug,
        description: "Description.",
        variants: [{ flavour: flavour!.id, price: 1000, active: true }],
        status: "published",
      },
    })
    try {
      await payload.update({
        collection: "desserts",
        id: created.id,
        locale: "en",
        data: { title: "Test cake", slug: enSlug, description: "Description." },
      })
      await page.goto(`/en/desserts/${frSlug}`)
      await expect(page).toHaveURL(new RegExp(`/en/desserts/${enSlug}$`))
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Test cake")
      await page.goto(`/fr/desserts/${enSlug}`)
      await expect(page).toHaveURL(new RegExp(`/fr/desserts/${frSlug}$`))
      await expect(page.locator("link[rel='alternate'][hreflang='en-CA']")).toHaveAttribute("href", new RegExp(`/en/desserts/${enSlug}$`))

      const missing = await page.goto("/fr/desserts/n-existe-pas")
      expect(missing?.status()).toBe(404)
    } finally {
      await payload.delete({ collection: "desserts", id: created.id })
    }
  })

  test("the cart page is not indexed", async ({ page }) => {
    await page.goto(CART.en)
    await expect(page.locator("meta[name='robots']")).toHaveAttribute("content", /noindex/)
  })
})

test.describe("ordering off", () => {
  test("desserts can be browsed, the page says ordering isn't open and nothing can be added", async ({ page }, info) => {
    const payload = await getTestPayload()
    await payload.updateGlobal({ slug: "dessert-settings", data: { orderingOpen: false } })
    try {
      for (const locale of ["fr", "en"] as const) {
        const m = MESSAGES[locale].storefront.desserts
        await page.goto(BASE[locale])
        await expect(page.locator("[data-dessert-card='marquesa']")).toBeVisible()
        await expect(page.locator("[data-ordering-closed]")).toContainText(m.closed_title)
        await expect(page.locator("[data-earliest]")).toHaveCount(0)
        await page.goto(`${BASE[locale]}/marquesa`)
        await expect(page.locator("[data-ordering-closed]")).toContainText(m.closed_title)
        await expect(page.getByRole("button", { name: m.add })).toHaveCount(0)
        await expect(page.getByRole("radio")).toHaveCount(0)
        await capture(page, info, `${locale}-detail-closed`)
      }
      // A cart kept from before stays visible, but can't continue.
      const dessert = (await payload.find({ collection: "desserts", where: { slug: { equals: "marquesa" } }, locale: "fr", limit: 1 })).docs[0]!
      const line = { dessertId: dessert.id, variantId: dessert.variants[0]!.id, quantity: 1, name: "Marquesa" }
      await store(page, JSON.stringify({ v: 1, lines: [line] }))
      await page.goto(CART.en)
      await expect(page.locator("[data-cart-line]")).toHaveCount(1)
      await expect(page.locator("[data-cart-closed]")).toBeVisible()
      await expect(page.locator("[data-cart-checkout]")).toHaveAttribute("data-can-continue", "false")
    } finally {
      await payload.updateGlobal({ slug: "dessert-settings", data: { orderingOpen: true } })
    }
  })
})

test.describe("links", () => {
  test("the products page and the footer link to the desserts", async ({ page }) => {
    await page.goto("/en/products")
    await expect(page.getByRole("main").getByRole("link", { name: en.storefront.desserts.cta_link })).toBeVisible()
    await expect(page.getByRole("contentinfo").getByRole("link", { name: en.layout.footer.desserts })).toHaveAttribute("href", "/en/desserts")
    await page.goto("/fr/produits")
    await expect(page.getByRole("contentinfo").getByRole("link", { name: fr.layout.footer.desserts })).toHaveAttribute("href", "/fr/desserts")
  })
})

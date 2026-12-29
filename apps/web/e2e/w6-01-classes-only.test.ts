import { expect, test } from "./fixtures"

// Locally, point CLASSES_ONLY_URL at a second server with SHOP_ENABLED unset.
const classesURL = process.env.CLASSES_ONLY_URL ?? "http://localhost:3101"
const hidden = /\/(?:products|produits|desserts|gateaux\/soumission|cakes\/quote)(?:[/?#<"]|$)/

for (const enabled of [false, true]) {
  test.describe(enabled ? "shop enabled" : "classes only", () => {
    if (!enabled) test.use({ baseURL: classesURL })

    for (const locale of ["fr", "en"]) {
      const fr = locale === "fr"
      const product = fr ? "produits" : "products"
      const quote = fr ? "gateaux/soumission" : "cakes/quote"
      const courses = fr ? "cours" : "courses"

      test(`${locale} navigation and structured data`, async ({ page }) => {
        expect((await page.goto(`/${locale}`))?.status()).toBe(200)
        for (const area of ["header", "footer"]) {
          const links = page.locator(`${area} a[href]`)
          const hrefs = await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")))
          expect(hrefs).toContain(`/${locale}/${courses}`)
          const shopLinks = [`/${locale}/${product}`]
          if (area === "footer") shopLinks.push(`/${locale}/desserts`, `/${locale}/${quote}`)
          expect(hrefs.filter((href) => href && hidden.test(href))).toEqual(enabled ? shopLinks : [])
        }
        if (!enabled) {
          const data = await page.locator('script[type="application/ld+json"]').allTextContents()
          expect(data.join("")).not.toMatch(hidden)
        }
        await page.setViewportSize({ width: 375, height: 800 })
        await page.getByRole("button", { name: /menu/i }).click()
        const dialog = page.getByRole("dialog")
        await expect(dialog.locator(`a[href="/${locale}/${courses}"]`)).toBeVisible()
        const links = await dialog.locator("a[href]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")))
        expect(links.filter((href) => href && hidden.test(href))).toEqual(enabled ? [`/${locale}/${product}`] : [])
      })

      if (!enabled) {
        test(`${locale} shop paths return direct 404s`, async ({ request }) => {
          for (const path of [
            product, product + "/sample", quote, "desserts", "desserts/sample",
            fr ? "desserts/panier" : "desserts/cart", fr ? "desserts/merci" : "desserts/thank-you",
          ]) {
            const response = await request.get(`/${locale}/${path}`, { maxRedirects: 0 })
            expect(response.status(), path).toBe(404)
          }
        })
      }
    }

    test("POST guards run before validation and cookie creation", async ({ request }) => {
      for (const route of ["dessert-checkout", "cake-requests"]) {
        const response = await request.post(`/api/${route}`, {
          headers: { Origin: "https://untrusted.invalid" },
          maxRedirects: 0,
        })
        expect(response.status()).toBe(enabled ? 403 : 404)
        expect(response.headers()["set-cookie"]).toBeUndefined()
      }
    })

    test("sitemap", async ({ request }) => {
      const response = await request.get("/sitemap.xml")
      expect(response.status()).toBe(200)
      const xml = await response.text()
      expect(xml).toContain("/fr/cours")
      if (!enabled) expect(xml).not.toMatch(hidden)
      else for (const path of ["fr/produits", "en/products", "fr/gateaux/soumission", "en/cakes/quote", "fr/desserts", "en/desserts"]) {
        expect(xml).toContain("/" + path)
      }
    })
  })
}

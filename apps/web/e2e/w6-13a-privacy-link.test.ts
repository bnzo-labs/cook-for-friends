import { PRIVACY_SLUGS } from "../src/modules/catalog/server/privacy-page"
import { getTestPayload, uid } from "../test/integration"
import { expect, test } from "./fixtures"

test.skip(!process.env.TEST_DATABASE_URL, "Requires a test database")

test("the footer follows publication of the localized privacy page", async ({ page }) => {
  test.setTimeout(90_000)
  const payload = await getTestPayload()
  const labels = { fr: "Politique de confidentialité", en: "Privacy policy" }
  const locales = ["fr", "en"] as const
  const footer = page.locator(".site-footer")
  const links = footer.locator(".site-footer-links a")
  async function expectAbsent() {
    for (const locale of locales) {
      await page.goto(`/${locale}`)
      await expect(links.first()).toBeVisible()
      await expect(footer.getByRole("link", { name: labels[locale] })).toHaveCount(0)
    }
  }

  await expectAbsent()
  const titles = { fr: `Page FR ${uid()}`, en: `Page EN ${uid()}` }
  async function switchLanguage(locale: "fr" | "en", home = false) {
    const path = home ? `/${locale}` : `/${locale}/${PRIVACY_SLUGS[locale]}`
    const selector = `a.locale-link[lang="${locale}"]:visible`
    const headerSwitch = page.locator("header").locator(selector)
    const footerSwitch = footer.locator(selector)
    await expect(headerSwitch).toHaveAttribute("href", path)
    await expect(footerSwitch).toHaveAttribute("href", path)
    await (locale === "en" ? headerSwitch : footerSwitch).click()
    await expect(page).toHaveURL(new URL(path, page.url()).href)
    if (!home) await expect(page).toHaveTitle(new RegExp(titles[locale]))
    // Client navigation can use a prefetched response. Verify the document too.
    expect((await page.reload())?.status()).toBe(200)
    if (!home) await expect(page).toHaveTitle(new RegExp(titles[locale]))
  }
  const { id } = await payload.create({
    collection: "pages",
    locale: "fr",
    data: { title: titles.fr, slug: PRIVACY_SLUGS.fr, _status: "draft" },
  })
  try {
    await expectAbsent()
    await payload.update({ collection: "pages", id, locale: "fr", data: { _status: "published" } })
    await page.setViewportSize({ width: 1440, height: 850 })
    await page.goto(`/fr/${PRIVACY_SLUGS.fr}`)
    await expect(page).toHaveTitle(new RegExp(titles.fr))
    await switchLanguage("en", true)
    await expect(footer.getByRole("link", { name: labels.en })).toHaveCount(0)

    await payload.update({
      collection: "pages",
      id,
      locale: "en",
      data: { title: titles.en, slug: PRIVACY_SLUGS.en, _status: "published" },
    })
    await page.goto(`/fr/${PRIVACY_SLUGS.fr}`)
    await switchLanguage("en")
    await switchLanguage("fr")

    for (const locale of locales) {
      await page.goto(`/${locale}`)
      const link = footer.getByRole("link", { name: labels[locale], exact: true })
      const href = `/${locale}/${PRIVACY_SLUGS[locale]}`
      await expect(link).toHaveAttribute("href", href)
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 850 })
        await expect(link).toBeVisible()
        expect(await footer.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
      }
      await links.nth(-2).focus()
      await page.keyboard.press("Tab")
      await expect(link).toBeFocused()
      await page.keyboard.press("Enter")
      await expect(page).toHaveURL(new RegExp(href + "$"))
      await expect(page.locator("main article")).toBeAttached()
    }

    await payload.update({ collection: "pages", id, data: { _status: "draft" } })
    await expectAbsent()
  } finally {
    await payload.delete({ collection: "pages", id })
  }
})

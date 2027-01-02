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
  const title = `Page ${uid()}`
  const { id } = await payload.create({
    collection: "pages",
    locale: "fr",
    data: { title, slug: PRIVACY_SLUGS.fr, _status: "draft" },
  })
  try {
    await payload.update({
      collection: "pages",
      id,
      locale: "en",
      data: { title, slug: PRIVACY_SLUGS.en, _status: "draft" },
    })
    await expectAbsent()
    await payload.update({ collection: "pages", id, data: { _status: "published" } })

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

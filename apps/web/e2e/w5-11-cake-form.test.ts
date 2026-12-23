import { test, expect, type Page, type TestInfo } from "./fixtures"
import AxeBuilder from "@axe-core/playwright"

import en from "../src/i18n/messages/en.json"
import fr from "../src/i18n/messages/fr.json"
import { getTestPayload } from "../test/integration"

/**
 * W5-11 cake quote form (FR + EN). Needs the CI database: the seed turns the form on, and the
 * "off" test flips the setting (then restores it), so this file runs serially.
 * Screenshots (empty, error, sent at 390 and 1440 px) are attached to the Playwright report.
 */

type Loc = "fr" | "en"
const PATH: Record<Loc, string> = { fr: "/fr/gateaux/soumission", en: "/en/cakes/quote" }
const PRODUCTS: Record<Loc, string> = { fr: "/fr/produits", en: "/en/products" }
const MESSAGES = { fr, en }
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]
const WIDTHS = [390, 1440]
// 1x1 PNG
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
)

const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const unique = () => `cake-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`

/** The route allows 5 requests per IP per hour. Each test gets its own address. */
async function ownAddress(page: Page) {
  const a = Math.floor(Math.random() * 250) + 1
  const b = Math.floor(Math.random() * 250) + 1
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `198.51.${a}.${b}` })
}

async function capture(page: Page, info: TestInfo, label: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    const result = await new AxeBuilder({ page }).withTags(TAGS).analyze()
    const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    expect(bad.map((v) => `${v.id}: ${v.nodes[0]?.html}`), `axe ${label} @${width}`).toEqual([])
    await info.attach(`${label}-${width}`, {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    })
  }
  await page.setViewportSize({ width: 1280, height: 900 })
}

async function fill(page: Page, over: Partial<Record<"name" | "email" | "date", string>> = {}) {
  await page.locator("#cake-name").fill(over.name ?? "Test Customer")
  await page.locator("#cake-phone").fill("514-555-0100")
  await page.locator("#cake-email").fill(over.email ?? unique())
  await page.locator("#cake-guests").fill("12")
  await page.locator("#cake-date").fill(over.date ?? iso(40))
  await page.locator("#cake-idea").fill("A two-tier cake with fresh berries.")
}

test.describe.configure({ mode: "serial" })

for (const locale of ["fr", "en"] as const) {
  const m = MESSAGES[locale].quotes

  test.describe(`cake form ${locale}`, () => {
    test("sends a full request with a photo and 'other'; double submit creates one", async ({ page }, info) => {
      await ownAddress(page)
      const posts: string[] = []
      page.on("request", (r) => {
        if (r.method() === "POST" && r.url().includes("/api/cake-requests")) posts.push(r.url())
      })
      await page.goto(PATH[locale])
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(m.page.heading)
      await expect(page.getByText(m.intro)).toBeVisible()
      await capture(page, info, `${locale}-empty`)

      // Labels are real labels (screen readers) and "which event" appears only for "other".
      await expect(page.getByLabel(m.form.event_other)).toHaveCount(0)
      await page.getByLabel(m.form.event_type, { exact: true }).selectOption("other")
      await page.getByLabel(m.form.event_other, { exact: true }).fill("Retirement party")

      const email = unique()
      await fill(page, { email })
      await page.locator("#cake-photos").setInputFiles({ name: "inspiration.png", mimeType: "image/png", buffer: PNG })
      await expect(page.locator("[data-photo-list] img")).toHaveCount(1)

      await page.getByRole("button", { name: m.form.submit }).dblclick()
      const sent = page.locator("[data-cake-sent]")
      await expect(sent).toBeVisible({ timeout: 20_000 })
      await expect(sent).toContainText(m.confirmation)
      await expect(sent).toContainText(email.toLowerCase())
      await expect(sent.getByRole("heading")).toBeFocused()
      expect(posts).toHaveLength(1)
      await capture(page, info, `${locale}-sent`)

      const payload = await getTestPayload()
      const found = await payload.find({
        collection: "cake-requests",
        where: { email: { equals: email.toLowerCase() } },
        overrideAccess: true,
        depth: 0,
      })
      expect(found.totalDocs).toBe(1)
      expect(found.docs[0]).toMatchObject({ eventType: "other", eventTypeOther: "Retirement party", locale })
      expect(found.docs[0]?.photos).toHaveLength(1)
    })

    test("shows a refusal next to its field, keeps what was typed, then succeeds", async ({ page }, info) => {
      await ownAddress(page)
      await page.goto(PATH[locale])
      await page.locator("#cake-event-type").selectOption("birthday")
      await fill(page, { name: "Kept Name", email: "not-an-email", date: iso(1) })
      // Keyboard submit: Enter in a text field.
      await page.locator("#cake-guests").press("Enter")

      const email = page.locator("#cake-email")
      await expect(page.locator("#cake-email-error")).toHaveText(m.errors.email)
      await expect(page.locator("#cake-date-error")).toHaveText(m.errors.date)
      await expect(email).toBeFocused()
      await expect(email).toHaveAttribute("aria-invalid", "true")
      await expect(page.locator("#cake-name")).toHaveValue("Kept Name")
      await expect(page.locator("#cake-idea")).toHaveValue("A two-tier cake with fresh berries.")
      await capture(page, info, `${locale}-error`)

      await email.fill(unique())
      await page.locator("#cake-date").fill(iso(40))
      await page.getByRole("button", { name: m.form.submit }).click()
      await expect(page.locator("[data-cake-sent]")).toBeVisible({ timeout: 20_000 })
    })

    test("a photo the browser can't open gets a message and the form keeps its content", async ({ page }) => {
      await page.goto(PATH[locale])
      await page.locator("#cake-name").fill("Still Here")
      await page.locator("#cake-photos").setInputFiles({ name: "broken.heic", mimeType: "image/heic", buffer: Buffer.from("nope") })
      const notice = page.locator("[data-photo-notice]")
      await expect(notice).toBeVisible()
      await expect(notice).toContainText("broken.heic")
      await expect(page.locator("#cake-name")).toHaveValue("Still Here")
      await expect(page.locator("[data-photo-list] img")).toHaveCount(0)

      // A good photo still works, and can be removed.
      await page.locator("#cake-photos").setInputFiles({ name: "ok.png", mimeType: "image/png", buffer: PNG })
      await expect(page.locator("[data-photo-list] img")).toHaveCount(1)
      await page.getByRole("button", { name: m.form.photo_remove.replace("{name}", "ok.png") }).click()
      await expect(page.locator("[data-photo-list] img")).toHaveCount(0)
    })

    test("is linked from the products page and the footer", async ({ page }) => {
      await page.goto(PRODUCTS[locale])
      await page.getByRole("main").getByRole("link", { name: m.page.cta_link }).click()
      await expect(page).toHaveURL(new RegExp(`${PATH[locale]}$`))
      await expect(page.getByRole("contentinfo").getByRole("link", { name: MESSAGES[locale].layout.footer.cake_quote })).toBeVisible()
    })

    test("while the form is off, says so and shows the contact email, without a form", async ({ page }, info) => {
      const payload = await getTestPayload()
      const site = await payload.findGlobal({ slug: "site-settings", depth: 0, overrideAccess: true })
      await payload.updateGlobal({ slug: "cake-form-settings", data: { enabled: false }, overrideAccess: true })
      try {
        await page.goto(PATH[locale])
        const closed = page.locator("[data-cake-closed]")
        await expect(closed).toContainText(m.page.closed_title)
        await expect(page.locator("form[data-cake-form]")).toHaveCount(0)
        if (site.contactEmail) await expect(closed.getByRole("link", { name: site.contactEmail })).toBeVisible()
        await capture(page, info, `${locale}-closed`)
      } finally {
        await payload.updateGlobal({ slug: "cake-form-settings", data: { enabled: true }, overrideAccess: true })
      }
    })
  })
}

import { test, expect, type Page, type TestInfo } from "./fixtures"
import AxeBuilder from "@axe-core/playwright"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import en from "../src/i18n/messages/en.json"
import fr from "../src/i18n/messages/fr.json"
import { getTestPayload } from "../test/integration"

/**
 * W5-11 cake quote form (FR + EN). Needs the CI database: the seed turns the form on, and the
 * "off" test flips the setting (then restores it). CI runs one worker (playwright.config.ts), so
 * tests never overlap and one failure doesn't skip the rest. Don't enable `fullyParallel` here.
 * Photo uploads go through the real storage code to the E2E job's fake S3 (test/e2e-s3).
 * Screenshots (empty, error, sent, closed at 390 and 1440 px) are attached to the Playwright
 * report and, with W511_SCREENSHOTS=1, written to e2e/__screenshots__/w5-11 (CI artifact).
 */

type Loc = "fr" | "en"
const PATH: Record<Loc, string> = { fr: "/fr/gateaux/soumission", en: "/en/cakes/quote" }
const PRODUCTS: Record<Loc, string> = { fr: "/fr/produits", en: "/en/products" }
const MESSAGES = { fr, en }
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]
const WIDTHS = [390, 1440]
const SHOT_DIR = path.join(process.cwd(), "e2e", "__screenshots__", "w5-11")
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
    const body = await page.screenshot({ fullPage: true })
    await info.attach(`${label}-${width}`, { body, contentType: "image/png" })
    if (process.env.W511_SCREENSHOTS === "1") {
      await mkdir(SHOT_DIR, { recursive: true })
      await writeFile(path.join(SHOT_DIR, `${label}-${width}.png`), body)
    }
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

/** Fake S3 control plane (started by the E2E job). Absent on a plain local run. */
const S3_CONTROL = process.env.E2E_FAKE_S3_CONTROL_URL ?? "http://127.0.0.1:12114"

async function storedObjects(prefix: string): Promise<{ key: string; size: number; contentType: string }[] | null> {
  try {
    const res = await fetch(`${S3_CONTROL}/__e2e/objects?prefix=${encodeURIComponent(prefix)}`)
    return ((await res.json()) as { data: { key: string; size: number; contentType: string }[] }).data
  } catch {
    if (process.env.CI) throw new Error("fake S3 control plane is not reachable")
    return null
  }
}

/** Width and height of a JPEG file. */
function jpegSize(buf: Buffer): { width: number; height: number } | null {
  let i = buf.indexOf(Buffer.from([0xff, 0xd8, 0xff]))
  if (i < 0) return null
  i += 2
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null
    const marker = buf[i + 1] ?? 0
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) }
    }
    i += 2 + buf.readUInt16BE(i + 2)
  }
  return null
}

/** A large JPEG drawn in the browser (no binary fixture in the repo). */
async function bigJpeg(page: Page, width: number, height: number): Promise<Buffer> {
  const bytes = await page.evaluate(
    async ([w = 0, h = 0]) => {
      const canvas = document.createElement("canvas")
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext("2d")!
      const grad = ctx.createLinearGradient(0, 0, w, h)
      grad.addColorStop(0, "#c0392b")
      grad.addColorStop(1, "#2980b9")
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = "#fff"
      ctx.fillRect(w / 4, h / 4, w / 2, h / 2)
      const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), "image/jpeg", 0.9))
      return Array.from(new Uint8Array(await blob.arrayBuffer()))
    },
    [width, height],
  )
  return Buffer.from(bytes)
}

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

      // The photo really reached storage (fake S3 keeps the uploaded bytes).
      const photoRef = found.docs[0]!.photos![0]!
      const photo = await payload.findByID({
        collection: "cake-request-photos",
        id: typeof photoRef === "object" ? photoRef.id : photoRef,
        overrideAccess: true,
        depth: 0,
      })
      expect(photo.filename).toBeTruthy()
      const stored = await storedObjects("")
      if (stored) {
        const object = stored.find((o) => o.key.endsWith(photo.filename as string))
        expect(object, `stored object for ${photo.filename}`).toBeTruthy()
        expect(object!.size).toBeGreaterThan(0)
        expect(object!.contentType).toMatch(/^image\//)
      }

      // "Make another request": focus goes to the first field, not the page body.
      await sent.getByRole("button", { name: m.form.sent_again }).click()
      await expect(page.locator("form[data-cake-form]")).toBeVisible()
      await expect(page.locator("#cake-name")).toBeFocused()
    })

    test("a large photo is shrunk in the browser to a JPEG of at most 1600 px", async ({ page }) => {
      await ownAddress(page)
      // Playwright can't read a request body that holds a file, so note the form's photos as they are sent.
      await page.addInitScript(() => {
        const send = window.fetch
        window.fetch = (input, init) => {
          if (init?.body instanceof FormData) Object.assign(window, { sentPhotos: init.body.getAll("photos") })
          return send(input, init)
        }
      })
      await page.goto(PATH[locale])
      const big = await bigJpeg(page, 4000, 3000)
      expect(jpegSize(big)).toEqual({ width: 4000, height: 3000 })

      await page.locator("#cake-event-type").selectOption("birthday")
      await fill(page)
      await page.locator("#cake-photos").setInputFiles({ name: "huge.jpg", mimeType: "image/jpeg", buffer: big })
      await expect(page.locator("[data-photo-list] img")).toHaveCount(1)
      await page.getByRole("button", { name: m.form.submit }).click()
      await expect(page.locator("[data-cake-sent]")).toBeVisible({ timeout: 20_000 })

      const photos = await page.evaluate(async () => {
        const files = (window as unknown as { sentPhotos: File[] }).sentPhotos
        return Promise.all(
          files.map(async (file) => {
            const { width, height } = await createImageBitmap(file)
            return { type: file.type, size: file.size, width, height }
          }),
        )
      })
      expect(photos).toHaveLength(1)
      expect(photos[0]).toMatchObject({ type: "image/jpeg", width: 1600, height: 1200 })
      expect(photos[0]!.size).toBeLessThan(big.length)
    })

    test("a photo refusal from the server puts focus on the photo control, even with the limit reached", async ({ page }) => {
      const payload = await getTestPayload()
      const settings = await payload.findGlobal({ slug: "cake-form-settings", depth: 0, overrideAccess: true })
      const max = Math.max(1, Math.min(5, settings.maxPhotos ?? 3))
      await page.route("**/api/cake-requests", (route) =>
        route.fulfill({
          status: 422,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              messageKey: "quotes.errors.invalid",
              details: [{ path: "photos", messageKey: "quotes.errors.image" }],
            },
          }),
        }),
      )
      await page.goto(PATH[locale])
      await page.locator("#cake-event-type").selectOption("birthday")
      await fill(page)
      const files = Array.from({ length: max }, (_, i) => ({ name: `p${i}.png`, mimeType: "image/png", buffer: PNG }))
      await page.locator("#cake-photos").setInputFiles(files)
      await expect(page.locator("[data-photo-list] img")).toHaveCount(max)

      await page.getByRole("button", { name: m.form.submit }).click()
      await expect(page.locator("#cake-photos-error")).toHaveText(m.errors.image)
      const input = page.locator("#cake-photos")
      await expect(input).toBeEnabled()
      await expect(input).toBeFocused()
      await expect(input).toHaveAttribute("aria-invalid", "true")
      // Our own, translated button; no browser "no file chosen" text.
      await expect(page.locator('label[for="cake-photos"]').filter({ hasText: m.form.photos_add })).toBeVisible()
      const box = await page.locator('label[for="cake-photos"]').filter({ hasText: m.form.photos_add }).boundingBox()
      expect(box!.height).toBeGreaterThanOrEqual(44)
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

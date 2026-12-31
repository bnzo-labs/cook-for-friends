import AxeBuilder from "@axe-core/playwright"
import path from "node:path"
import type { Payload } from "payload"

import { getTestPayload } from "../test/integration"
import { seedPortalDemo, type PortalDemo } from "../test/portal-demo-fixtures"
import { makeNamedCustomer, mintLoginToken } from "../test/portal-fixtures"
import { expect, test, type Page } from "./fixtures"

/**
 * W4-24 portal redesign. Same throwaway-DB contract as W3-01 / W3-03b.
 * Screenshots: W424_SCREENSHOTS=1 (+ optional W424_SHOT_DIR) ->
 * <dir>/<locale>-<name>-<width>.png
 */
test.skip(!process.env.TEST_DATABASE_URL, "needs a throwaway DB branch (local / CI)")

const SHOT_DIR = process.env.W424_SHOT_DIR ?? path.join(process.cwd(), "e2e", "__screenshots__", "w4-24")
const SHOTS = process.env.W424_SCREENSHOTS === "1"
const WIDTHS = [390, 768, 1440] as const

type Loc = "fr" | "en"
const account = (l: Loc) => (l === "fr" ? "/fr/compte" : "/en/account")
const SUB = {
  sessions: { fr: "sessions", en: "sessions" },
  history: { fr: "historique", en: "history" },
  receipts: { fr: "recus", en: "receipts" },
  profile: { fr: "profil", en: "profile" },
} as const
const coursePath = (l: Loc, slugs: { fr: string; en: string }) => `${account(l)}/${l === "fr" ? "cours" : "courses"}/${slugs[l]}`

let payload: Payload
let w: PortalDemo

test.beforeAll(async () => {
  test.setTimeout(180_000)
  payload = await getTestPayload()
  w = await seedPortalDemo(payload)
})

async function signIn(page: Page, customerId: number, locale: Loc) {
  const token = await mintLoginToken(payload, customerId)
  await page.goto(`${locale === "fr" ? "/fr/connexion/verifier" : "/en/auth/verify"}?token=${token}`)
  await page.locator("[data-verify-submit]").click()
  await page.waitForURL((u) => !u.pathname.includes("verifier") && !u.pathname.includes("verify"))
}

const doneLesson = (l: Loc) => `${coursePath(l, w.finished.slugs)}/${w.finishedLessons[0]}`
const videoLesson = (l: Loc) => `${coursePath(l, w.started.slugs)}/${w.startedLessons[1]}`

const box = async (page: Page, selector: string) => {
  const b = await page.locator(selector).first().boundingBox()
  if (!b) throw new Error(`no box for ${selector}`)
  return b
}

test("header: one logo, opaque, nothing slides under it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 })
  await signIn(page, w.student.id, "en")
  await page.goto(doneLesson("en"))

  // Problem 1: the logo is the wordmark, so the home link holds no second one.
  const home = page.locator("header").getByRole("link", { name: /Cook for Friends/ })
  await expect(home.locator("img")).toHaveCount(1)
  await expect(home).toHaveText("")

  // Problem 2: solid background, and both sticky columns stop below the header.
  const style = await page.locator("body header").first().evaluate((el) => {
    const s = getComputedStyle(el)
    return { blur: s.backdropFilter, background: s.backgroundColor }
  })
  expect(style.blur).toBe("none")
  expect(style.background).not.toMatch(/rgba\(|\/ 0?\.\d/)
  await page.evaluate(() => window.scrollTo(0, 400))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300)
  const header = await box(page, "body header")
  // The account menu no longer sticks (W6-07a); the course aside still does.
  for (const selector of ["#course-aside-heading"]) {
    expect((await box(page, selector)).y, selector).toBeGreaterThanOrEqual(header.y + header.height)
  }
})

test("text lesson: content first, quiet list, one clear next step, earned certificate", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await signIn(page, w.student.id, "fr")
  await page.goto(doneLesson("fr"))

  // Problem 3: no player box, lesson text above the fold and larger than body copy.
  await expect(page.locator("[data-video-state], [data-video-placeholder]")).toHaveCount(0)
  const second = page.locator("[data-lesson] p", { hasText: "Travaillez le beurre" })
  const textBox = await second.boundingBox()
  expect(textBox && textBox.y + textBox.height).toBeLessThan(900)
  expect(await second.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(19)

  // Problem 5: the account menu shows where you are, also inside a course.
  const menu = page.getByRole("navigation", { name: "Menu du compte" })
  await expect(menu.locator("[aria-current]")).toHaveText("En ligne")
  await expect(menu.getByRole("list")).toHaveCount(1)

  // Problem 6: no preview chip (lesson 1 is a preview lesson), one current row.
  const list = page.locator("[data-lesson-list]")
  await expect(list).not.toContainText(/aperçu/i)
  await expect(list.locator('[aria-current="page"]')).toHaveCount(1)

  // Problem 7: "done" reads at full strength; next lesson is the primary action.
  await expect(page.locator("[data-mark-complete]")).toHaveCSS("opacity", "1")
  const next = page.locator("[data-next-lesson]")
  await expect(next).toContainText("La crème pâtissière")

  // Problem 8: rendered sheet with the student's name, plus code and download.
  const card = page.locator("[data-certificate-card]")
  await expect(card.locator("[data-certificate-preview]")).toContainText("Maude Gélinas")
  await expect(card).toContainText(w.code)
  await expect(card.locator("[data-certificate-download]")).toBeVisible()

  await next.click()
  await page.waitForURL((u) => u.pathname.endsWith(`/${w.finishedLessons[1]}`))
})

test("axe: every portal page at 320 and 1440", async ({ page }) => {
  test.setTimeout(240_000)
  await signIn(page, w.student.id, "fr")
  const urls = [
    doneLesson("fr"),
    videoLesson("fr"),
    account("fr"),
    coursePath("fr", w.finished.slugs),
    `${account("fr")}/${SUB.sessions.fr}`,
    `${account("fr")}/${SUB.history.fr}`,
    `${account("fr")}/${SUB.receipts.fr}`,
    `${account("fr")}/${SUB.profile.fr}`,
  ]
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const url of urls) {
      await page.goto(url)
      await expect(page.locator("h1")).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${url} @${width}`).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).analyze()
      // Soft: one run reports every page, not just the first with a problem.
      expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${url} @${width}`).toEqual([])
    }
  }
})

for (const locale of ["fr", "en"] as const) {
  test(`screenshots ${locale}`, async ({ page }) => {
    test.skip(!SHOTS, "opt-in: W424_SCREENSHOTS=1")
    test.setTimeout(600_000)
    const snap = async (name: string, url: string) => {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(url)
        await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" })
        // Not "networkidle": the video page keeps refreshing its playback URL.
        await page.waitForLoadState("load")
        await page.waitForTimeout(500)
        await page.evaluate(async () => {
          await document.fonts.ready
          window.scrollTo(0, 0)
        })
        await page.screenshot({ path: path.join(SHOT_DIR, `${locale}-${name}-${width}.png`), fullPage: true })
      }
    }
    await signIn(page, w.student.id, locale)
    await snap("dashboard", account(locale))
    await snap("sessions", `${account(locale)}/${SUB.sessions[locale]}`)
    await snap("history", `${account(locale)}/${SUB.history[locale]}`)
    await snap("receipts", `${account(locale)}/${SUB.receipts[locale]}`)
    await snap("profile", `${account(locale)}/${SUB.profile[locale]}`)
    await snap("course", coursePath(locale, w.finished.slugs))
    await snap("lesson-text-done", doneLesson(locale))
    await snap("lesson-video", videoLesson(locale))
    // Same framing as the founder's screenshot: lesson page scrolled under the sticky header.
    await page.setViewportSize({ width: 1440, height: 760 })
    await page.goto(doneLesson(locale))
    await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" })
    await page.waitForLoadState("load")
    await page.evaluate(() => window.scrollTo(0, 120))
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(SHOT_DIR, `${locale}-lesson-scrolled-1440.png`) })
    const empty = await makeNamedCustomer(payload, { locale })
    await page.context().clearCookies()
    await signIn(page, empty.id, locale)
    await snap("empty", account(locale))
  })
}

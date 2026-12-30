import path from "node:path"
import type { Payload } from "payload"

import { getTestPayload, uid } from "../test/integration"
import { makeNamedCustomer, makePaidOrder, makeSeat, mintLoginToken } from "../test/portal-fixtures"
import { expect, test, type Page } from "./fixtures"

/**
 * W6-05 public home: opening film, class list, header, footer and "page not found".
 * The class list needs rows it can rely on, so those tests create their own courses and sessions
 * on the throwaway DB branch (TEST_DATABASE_URL) and cancel them afterwards.
 * Screenshots land in test-results/w6-05/ (CI uploads that folder).
 */
const SHOT_DIR = path.join(process.cwd(), "test-results", "w6-05")
const HAS_DB = Boolean(process.env.TEST_DATABASE_URL)
// Locally, point CLASSES_ONLY_URL at a second server with SHOP_ENABLED unset.
const classesURL = process.env.CLASSES_ONLY_URL ?? "http://localhost:3101"

type Loc = "fr" | "en"
const LOCALES: Loc[] = ["fr", "en"]
const home = (l: Loc) => `/${l}`
const courses = (l: Loc) => (l === "fr" ? "/fr/cours" : "/en/courses")
const DAY = 86_400_000
const HOUR = 3_600_000

const HEADLINE = {
  fr: /La pâtisserie, ça se fait entre amis\./,
  en: /Pastry is better made with friends\./,
}

/** Waits for the opening film to settle on the finished photo (or for the photo to show directly). */
async function filmFinished(page: Page) {
  await page.locator('[data-home-hero][data-film="rest"]').waitFor({ timeout: 40_000 })
  await page.waitForTimeout(700) // the film fades out over 400ms
}

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

// ───────── Opening, header, not found: no created data needed ─────────

for (const locale of LOCALES) {
  test.describe(`opening and header /${locale}`, () => {
    test("headline, sentence and button; no request to another domain", async ({ page, baseURL }) => {
      const foreign: string[] = []
      const origin = new URL(baseURL ?? "http://localhost:3000").origin
      page.on("request", (req) => {
        if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin) foreign.push(req.url())
      })
      const response = await page.goto(home(locale))
      expect(response?.status()).toBe(200)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(HEADLINE[locale])
      const hero = page.locator("[data-home-hero]")
      await expect(hero.locator("p")).toBeVisible()
      const cta = hero.getByRole("link").first()
      await expect(cta).toBeVisible()
      await filmFinished(page)
      expect(foreign).toEqual([])
    })

    test("the first frame shows at once, and gives way when the film moves", async ({ page }) => {
      await page.route("**/home/film.mp4", () => {}) // the film never arrives
      await page.goto(home(locale), { waitUntil: "domcontentloaded" })
      const first = page.locator(".home-first")
      await expect(first).toHaveCSS("opacity", "1")
      await expect(page.locator("[data-home-hero]")).not.toHaveAttribute("data-moving", "")
      await page.unroute("**/home/film.mp4")

      await page.goto(home(locale))
      await filmFinished(page)
      await expect(first).toHaveCSS("opacity", "0")
    })

    test("the photo goes through next/image", async ({ page }) => {
      await page.goto(home(locale))
      const src = await page.locator(".home-photo").getAttribute("src")
      expect(src).toMatch(/^\/_next\/image\?url=%2Fhome%2Ffinished\.jpg/)
    })

    test("header lies on the picture, then turns light; other pages start light and cover nothing", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(home(locale))
      const header = page.getByRole("banner")
      await expect(header).toHaveAttribute("data-tone", "photo")
      expect(await header.evaluate((el) => getComputedStyle(el).position)).toBe("fixed")
      await page.evaluate(() => window.scrollTo(0, document.querySelector<HTMLElement>("[data-home-hero]")!.offsetHeight))
      await expect(header).toHaveAttribute("data-tone", "solid")

      await page.goto(courses(locale))
      const light = page.getByRole("banner")
      await expect(light).toHaveAttribute("data-tone", "solid")
      expect(await light.evaluate((el) => getComputedStyle(el).position)).toBe("sticky")
      const [h, m] = await Promise.all([light.boundingBox(), page.locator("main").boundingBox()])
      expect(m!.y).toBeGreaterThanOrEqual(h!.y + h!.height - 1)
    })

    test("header links, and Online only when an online course is published", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(home(locale))
      const nav = page.getByRole("banner").getByRole("navigation").first()
      const names = await nav.getByRole("link").allInnerTexts()
      const online = names.some((n) => /^(en ligne|online)$/i.test(n.trim()))
      expect(names.length).toBeGreaterThanOrEqual(3)
      expect(names.some((n) => /^(cours|classes)$/i.test(n.trim()))).toBe(true)
      expect(names.some((n) => /^contact$/i.test(n.trim()))).toBe(true)
      expect(names.some((n) => /^(mon compte|my account)$/i.test(n.trim()))).toBe(true)
      await expect(page.getByRole("banner").getByRole("link", { name: locale === "fr" ? /english/i : /français/i })).toBeVisible()
      // Home, header and footer agree: no online mention without a published online course.
      await expect(page.locator(".home-online")).toHaveCount(online ? 1 : 0)
      if (!online) {
        const text = await page.locator("main, header, footer").allInnerTexts()
        expect(text.join(" ")).not.toMatch(/en ligne|online/i)
      }
    })

    test("phone: a visible Book link beside the menu, menu holds the same links, targets are 44px", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(home(locale))
      const header = page.getByRole("banner")
      const book = header.getByRole("link", { name: locale === "fr" ? "Réserver" : "Book" })
      await expect(book).toBeVisible()
      const menu = header.getByRole("button", { name: /menu/i })
      for (const el of [book, menu]) expect((await el.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await menu.click()
      const dialog = page.getByRole("dialog")
      await expect(dialog.getByRole("link", { name: locale === "fr" ? "Cours" : "Classes" })).toBeVisible()
      await expect(dialog.getByRole("link", { name: "Contact" })).toBeVisible()
      await expect(dialog.getByRole("link", { name: locale === "fr" ? "Mon compte" : "My account" })).toBeVisible()
    })

    test("footer: question, address, links and language", async ({ page }) => {
      await page.goto(home(locale))
      const footer = page.getByRole("contentinfo")
      await expect(footer.getByRole("heading", { name: locale === "fr" ? "Une question?" : "Have a question?" })).toBeVisible()
      await expect(footer.getByRole("link", { name: "info@cookforfriends.ca" })).toHaveAttribute("href", "mailto:info@cookforfriends.ca")
      await expect(footer.getByRole("link", { name: locale === "fr" ? "Cours" : "Classes" })).toBeVisible()
    })

    test("a 60-character headline stays off the cake", async ({ page }) => {
      const long = "La pâtisserie se fait entre amis, en petit groupe, à Laval !"
      expect(long).toHaveLength(60)
      const sizes = [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
        { width: 1600, height: 900 },
        { width: 1920, height: 1080 },
        { width: 2560, height: 1440 },
      ]
      for (const size of sizes) {
        await page.setViewportSize(size)
        await page.goto(home(locale))
        // The page is edited only once React has taken it over (it sets data-film then). Before that, React
        // finds text it didn't write, rebuilds the opening, and the boxes read below are gone for a moment.
        await page.locator("[data-home-hero][data-film]").waitFor({ state: "attached" })
        await page.evaluate((text) => {
          const hero = document.querySelector<HTMLElement>("[data-home-hero]")!
          hero.dataset.length = "long" // what headingLength() gives past 44 characters
          hero.querySelector("h1")!.textContent = text
        }, long)
        const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!
        const [h1, cta, media] = await Promise.all([box("[data-home-hero] h1"), box(".home-cta"), box(".home-media")])
        if (size.width >= 1000) {
          // Wide: the words end before the plate (42% across the photo).
          expect(h1.x + h1.width, `${size.width}: words end before the plate`).toBeLessThanOrEqual(media.x + 0.421 * media.width + 1)
          // The cake and the plate are whole: plate's right end and bottom on screen, cherries below the top.
          expect(media.x + 0.8065 * media.width, `${size.width}: plate's right end`).toBeLessThanOrEqual(size.width + 1)
          expect(media.y + 0.876 * media.height, `${size.width}: plate's bottom`).toBeLessThanOrEqual(size.height + 1)
          expect(media.y + 0.235 * media.height, `${size.width}: cherries`).toBeGreaterThanOrEqual(-1)
        } else {
          // Upright: the button ends above the cherries (23.5% down the photo).
          expect(cta.y + cta.height).toBeLessThanOrEqual(media.y + 0.235 * media.height + 1)
        }
        await noSidewaysScroll(page)
      }
    })

    test("page not found: localized, header, one sentence, link to the classes, status 404", async ({ page }) => {
      const response = await page.goto(`/${locale}/cette-page-nexiste-pas`)
      expect(response?.status()).toBe(404)
      await expect(page.getByRole("banner")).toBeVisible()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        locale === "fr" ? /n’existe pas|a changé/ : /doesn’t exist|has moved/,
      )
      await expect(page.getByRole("main").getByRole("link", { name: locale === "fr" ? "Voir les cours" : "See the classes" })).toHaveAttribute("href", courses(locale))
    })
  })
}

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" })
  test("the photo shows directly, the film is never asked for", async ({ page }) => {
    const asked: string[] = []
    page.on("request", (req) => {
      if (req.url().includes("film.mp4")) asked.push(req.url())
    })
    await page.goto(home("fr"))
    await expect(page.locator("[data-home-hero]")).toHaveAttribute("data-film", "rest")
    expect(await page.locator(".home-photo").evaluate((el) => getComputedStyle(el).opacity)).toBe("1")
    await expect(page.locator(".home-film")).toHaveCount(0)
    expect(asked).toEqual([])
  })
})

test.describe("film that fails", () => {
  test("the photo shows when the film cannot load", async ({ page }) => {
    await page.route("**/home/film.mp4", (route) => route.abort())
    await page.goto(home("en"))
    await expect(page.locator("[data-home-hero]")).toHaveAttribute("data-film", "rest", { timeout: 15_000 })
    expect(await page.locator(".home-photo").evaluate((el) => getComputedStyle(el).opacity)).toBe("1")
  })
})

test("the phone menu and Book show on phones only, the full links on laptops only", async ({ page }) => {
  for (const path of ["/fr", "/fr/cours"]) {
    for (const [width, phone] of [[390, true], [1440, false]] as const) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      const header = page.locator("header.site-header")
      await expect(header.locator(".site-menu-button")).toBeVisible({ visible: phone })
      await expect(header.locator(".site-book")).toBeVisible({ visible: phone })
      await expect(header.locator("nav.site-nav")).toBeVisible({ visible: !phone })
    }
  }
})

test.describe("no sideways scroll", () => {
  for (const width of [320, 390, 768, 1024, 1440, 1920, 2560]) {
    for (const locale of LOCALES) {
      test(`${locale} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(home(locale))
        await noSidewaysScroll(page)
        await filmFinished(page)
        await noSidewaysScroll(page)
      })
    }
  }
})

test.describe("hidden shop address (classes only)", () => {
  test.use({ baseURL: classesURL })
  for (const [locale, pathname] of [["fr", "/fr/produits"], ["en", "/en/cakes/quote"], ["fr", "/fr/desserts/panier"]] as const) {
    test(`${pathname} shows the same page, status 404, same address`, async ({ page }) => {
      const response = await page.goto(pathname)
      expect(response?.status()).toBe(404)
      expect(new URL(page.url()).pathname).toBe(pathname)
      await expect(page.getByRole("banner")).toBeVisible()
      await expect(page.getByRole("main").getByRole("link", { name: locale === "fr" ? "Voir les cours" : "See the classes" })).toBeVisible()
    })
  }
  test("the hidden API routes keep their answer", async ({ request }) => {
    for (const route of ["dessert-checkout", "cake-requests"]) {
      const response = await request.post(`/api/${route}`, { headers: { Origin: "https://untrusted.invalid" }, maxRedirects: 0 })
      expect(response.status()).toBe(404)
    }
  })
})

// ───────── Class list: needs its own courses and sessions ─────────

test.describe("class list", () => {
  test.skip(!HAS_DB, "needs a throwaway DB branch (local / CI)")
  test.describe.configure({ mode: "serial" })

  let payload: Payload
  const run = uid()
  const created = { sessions: [] as number[] }
  const world = {} as {
    open: { id: number; slugFr: string; slugEn: string; title: string; session: number }
    full: { id: number; slugFr: string; slugEn: string; title: string; session: number }
    cancelled: { title: string }
    draft: { title: string }
    openSeats: { session: number }
  }

  async function course(label: string, status: "published" | "draft") {
    const slugFr = `e2e-home-${label}-fr-${run}`
    const slugEn = `e2e-home-${label}-en-${run}`
    const title = `[E2E home] ${label} ${run}`
    const context = { skipStripeSync: true }
    const doc = await payload.create({
      collection: "courses",
      overrideAccess: true,
      context,
      data: {
        title, slug: slugFr, format: "in_person", price: 7500, status, _status: status,
        stripePriceId: `price_e2e_home_${label}_${run}`, stripeProductId: `prod_e2e_home_${label}_${run}`, stripeSyncStatus: "synced",
      },
    })
    await payload.update({ collection: "courses", id: doc.id, locale: "en", overrideAccess: true, context, data: { title, slug: slugEn } })
    return { id: Number(doc.id), slugFr, slugEn, title }
  }

  async function session(courseId: number, hoursFromNow: number, capacity: number, status: "scheduled" | "cancelled" = "scheduled") {
    const start = new Date(Date.now() + hoursFromNow * HOUR)
    const doc = await payload.create({
      collection: "sessions",
      overrideAccess: true,
      data: { course: courseId, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + 3 * HOUR).toISOString(), capacity, status },
    })
    created.sessions.push(Number(doc.id))
    return Number(doc.id)
  }

  async function takeSeat(courseDoc: { id: number; title: string }, sessionId: number, index: number) {
    const customer = await makeNamedCustomer(payload, { firstName: "Test", lastName: "Guest" })
    const order = await makePaidOrder(payload, customer.id, courseDoc as never, { sessionId })
    await makeSeat(payload, { sessionId, customerId: customer.id, orderId: order.id, index })
  }

  test.beforeAll(async () => {
    test.setTimeout(180_000)
    payload = await getTestPayload()
    const open = await course("open", "published")
    const full = await course("full", "published")
    const cancelled = await course("cancelled", "published")
    const draft = await course("draft", "draft")
    world.open = { ...open, session: await session(open.id, 30, 5) }
    world.openSeats = { session: world.open.session }
    world.full = { ...full, session: await session(full.id, 31, 1) }
    await takeSeat(full, world.full.session, 0)
    world.cancelled = { title: cancelled.title }
    await session(cancelled.id, 32, 5, "cancelled")
    world.draft = { title: draft.title }
    await session(draft.id, 33, 5)
  })

  test.afterAll(async () => {
    if (!payload) return
    for (const id of created.sessions) {
      await payload.update({ collection: "sessions", id, overrideAccess: true, data: { status: "cancelled" } }).catch(() => undefined)
    }
  })

  const rows = (page: Page) => page.locator("li.home-course[data-session-id]")

  for (const locale of LOCALES) {
    test(`${locale}: by date, with the day, name, time, places and price; cancelled and unpublished never show`, async ({ page }) => {
      const response = await page.goto(home(locale))
      expect(response?.headers()["cache-control"] ?? "").not.toMatch(/s-maxage|stale-while-revalidate/)
      await expect(page.getByRole("heading", { level: 2, name: locale === "fr" ? "Prochains cours" : "Upcoming classes" })).toBeVisible()

      const list = rows(page)
      expect(await list.count()).toBeLessThanOrEqual(12)
      const open = list.filter({ hasText: world.open.title })
      await expect(open).toHaveCount(1)
      // Every class names its day for screen readers; the date is drawn once, on the first class of each day.
      const days = await list.evaluateAll((els) =>
        els.map((el) => ({ day: el.querySelector(".sr-only")?.textContent ?? "", drawn: el.querySelector(".home-date b") !== null })),
      )
      expect(days.length).toBeGreaterThan(0)
      expect(days.every((d) => /\d/.test(d.day))).toBe(true)
      expect(days.map((d) => d.drawn)).toEqual(days.map((d, i) => i === 0 || d.day !== days[i - 1]!.day))
      await expect(open.locator(".home-time")).toBeVisible()
      await expect(open.locator(".home-price")).toContainText("75")
      await expect(open.locator(".home-left")).toContainText("5")
      await expect(list.filter({ hasText: world.cancelled.title })).toHaveCount(0)
      await expect(list.filter({ hasText: world.draft.title })).toHaveCount(0)

      const starts = await list.locator("time").evaluateAll((els) => els.map((e) => Date.parse(e.getAttribute("datetime") ?? "")))
      expect(starts).toEqual([...starts].sort((a, b) => a - b))
    })
  }

  test("a row's own address is the cart for that session (the sheet opens on a click: see w6-06)", async ({ page }) => {
    await page.goto(home("en"))
    const link = rows(page).filter({ hasText: world.open.title }).getByRole("link")
    await expect(link).toHaveAttribute("href", new RegExp(`/en/cart\\?session=${world.open.session}$`))
    await page.goto((await link.getAttribute("href")) ?? "/")
    await expect(page).toHaveURL(new RegExp(`/en/cart\\?session=${world.open.session}$`))
  })

  for (const locale of LOCALES) {
    test(`${locale}: a full class says so and leads to its course page with the waitlist`, async ({ page }) => {
      await page.goto(home(locale))
      const row = rows(page).filter({ hasText: world.full.title })
      await expect(row).toHaveCount(1)
      await expect(row).toContainText(locale === "fr" ? /Complet/ : /Full/)
      // Without the sheet (a click opens it, see w6-05), the row's own address is the course page.
      const href = await row.getByRole("link").getAttribute("href")
      expect(href).toMatch(new RegExp(`${courses(locale)}/${locale === "fr" ? world.full.slugFr : world.full.slugEn}$`))
      await page.goto(href ?? "/")
      await expect(page.locator(`li.home-course.full[data-session-id="${world.full.session}"]`)).toBeVisible({ timeout: 15_000 })
    })
  }

  test("places left are live, never cached", async ({ page }) => {
    const left = async () => {
      await page.goto(home("fr"))
      return Number(await rows(page).filter({ hasText: world.open.title }).getAttribute("data-seats-left"))
    }
    expect(await left()).toBe(5)
    await takeSeat({ id: world.open.id, title: world.open.title }, world.open.session, 0)
    expect(await left()).toBe(4)
  })

  test("screenshots: home top (film finished), home full page, course, login, account, not found", async ({ browser, baseURL }) => {
    test.setTimeout(240_000)
    const customer = await makeNamedCustomer(payload, { firstName: "Test", lastName: "Guest" })
    for (const locale of LOCALES) {
      for (const width of [390, 1440]) {
        const context = await browser.newContext({ baseURL, viewport: { width, height: width === 390 ? 844 : 900 } })
        const page = await context.newPage()
        const shot = (name: string, fullPage = false) =>
          page.screenshot({ path: path.join(SHOT_DIR, `${locale}-${name}-${width}.png`), fullPage })
        const settle = async () => {
          await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" })
          await page.evaluate(() => document.fonts.ready)
        }

        await page.goto(home(locale))
        await filmFinished(page)
        await settle()
        await shot("home-top")
        await shot("home-full", true)

        await page.goto(`${courses(locale)}/${locale === "fr" ? world.open.slugFr : world.open.slugEn}`)
        await settle()
        await shot("course", true)

        await page.goto(locale === "fr" ? "/fr/connexion" : "/en/auth/login")
        await settle()
        await shot("login", true)

        const token = await mintLoginToken(payload, customer.id)
        await page.goto(`${locale === "fr" ? "/fr/connexion/verifier" : "/en/auth/verify"}?token=${token}`)
        await page.locator("[data-verify-submit]").click()
        await page.waitForURL((u) => !/verifier|verify/.test(u.pathname))
        await page.goto(locale === "fr" ? "/fr/compte" : "/en/account")
        await settle()
        await shot("account", true)

        await page.goto(`/${locale}/cette-page-nexiste-pas`)
        await settle()
        await shot("not-found", true)
        await context.close()
      }
    }
  })
})

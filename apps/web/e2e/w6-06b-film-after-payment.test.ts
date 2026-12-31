import path from "node:path"

import { expect, test, type Locator, type Page } from "./fixtures"

/**
 * W6-06b: the opening's headline on wide screens, the film's pause button, and the pages after payment.
 * None of these tests creates data. Pictures land in test-results/w6-06b/ (CI uploads that folder).
 * The pause tests need a browser that can play the film (MP4): they say so and skip when it can't,
 * instead of failing for a reason that has nothing to do with the button.
 */
const SHOT_DIR = path.join(process.cwd(), "test-results", "w6-06b")

type Loc = "fr" | "en"
const LOCALES: Loc[] = ["fr", "en"]
const home = (l: Loc) => `/${l}`

const LABELS = {
  fr: { pause: "Mettre le film en pause", play: "Reprendre le film" },
  en: { pause: "Pause the film", play: "Play the film" },
}
const LONG_HEADLINE = "La pâtisserie se fait entre amis, en petit groupe, à Laval !"

const hero = (page: Page) => page.locator("[data-home-hero]")
/** React sets data-film when it has taken the page over; before that, editing the page would be undone. */
const hydrated = (page: Page) => page.locator("[data-home-hero][data-film]").waitFor({ state: "attached" })

type Box = { x: number; y: number; width: number; height: number }
const box = async (locator: Locator): Promise<Box> => (await locator.first().boundingBox())!
const hits = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

async function canPlayFilm(page: Page) {
  return page.evaluate(() => document.createElement("video").canPlayType("video/mp4") !== "")
}

const film = (page: Page) => page.locator(".home-film")
const filmState = (page: Page) => film(page).evaluate((v: HTMLVideoElement) => ({ paused: v.paused, t: v.currentTime }))

/** Call before page.goto: remembers if the pause button was in the page at any moment, however short. */
async function watchToggle(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __toggleSeen: boolean }
    w.__toggleSeen = false
    new MutationObserver(() => {
      if (document.querySelector(".home-film-toggle")) w.__toggleSeen = true
    }).observe(document, { childList: true, subtree: true })
  })
}
const toggleSeen = (page: Page) => page.evaluate(() => (window as unknown as { __toggleSeen: boolean }).__toggleSeen)

async function shot(page: Page, name: string) {
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: path.join(SHOT_DIR, name) })
}

// ───────── Headline on wide screens ─────────

const WIDE = [
  { width: 1440, height: 900 },
  { width: 1600, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
]
const ULTRAWIDE = [
  { width: 3440, height: 1440 },
  { width: 5120, height: 1440 },
]

test.describe("opening: the words follow the page column and stay off the plate", () => {
  test.use({ reducedMotion: "reduce" }) // the finished photo, directly: the state the pictures and sizes are about
  for (const locale of LOCALES) {
    test(`${locale}: default headline ends before the plate, the cake is whole, type is not smaller on wider screens`, async ({ page }) => {
      const sizes: Record<number, number> = {}
      for (const size of WIDE) {
        await page.setViewportSize(size)
        await page.goto(home(locale))
        await hydrated(page)
        const [h1, media] = [await box(page.locator("[data-home-hero] h1")), await box(page.locator(".home-media"))]
        expect(h1.x + h1.width, `${size.width}: words end before the plate`).toBeLessThanOrEqual(media.x + 0.421 * media.width + 1)
        expect(media.x + 0.8065 * media.width, `${size.width}: plate's right end`).toBeLessThanOrEqual(size.width + 1)
        expect(media.y + 0.876 * media.height, `${size.width}: plate's bottom`).toBeLessThanOrEqual(size.height + 1)
        expect(media.y + 0.235 * media.height, `${size.width}: cherries`).toBeGreaterThanOrEqual(-1)
        sizes[size.width] = parseFloat(await page.locator("[data-home-hero] h1").evaluate((el) => getComputedStyle(el).fontSize))
        await noSidewaysScroll(page)
      }
      expect(sizes[1920], "1920: type size").toBeGreaterThanOrEqual(72)
      expect(sizes[2560], "2560 not smaller than 1920").toBeGreaterThanOrEqual(sizes[1920]!)
    })
  }

  for (const size of ULTRAWIDE) {
    test(`${size.width} x ${size.height}: the words keep at least 340px, clear of the plate, no sideways scroll`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto(home("fr"))
      await hydrated(page)
      const h1 = await box(page.locator("[data-home-hero] h1"))
      const p = await box(page.locator("[data-home-hero] p"))
      const media = await box(page.locator(".home-media"))
      const plateStart = media.x + 0.421 * media.width
      for (const [name, b] of [["headline", h1], ["sentence", p]] as const) {
        expect(b.x + b.width, `${name} ends before the plate`).toBeLessThanOrEqual(plateStart + 1)
      }
      const left = Math.min(h1.x, p.x)
      expect(plateStart - left, "room for the words").toBeGreaterThanOrEqual(340)
      expect(h1.width, "headline width").toBeGreaterThanOrEqual(340 * 0.7) // balanced text may be narrower than its room, never squeezed
      expect(media.x + 0.8065 * media.width, "plate's right end").toBeLessThanOrEqual(size.width + 1)
      // The photo fills the window, so past about 2.8 times as wide as high it is too tall to show the plate's bottom.
      if (size.width / size.height < 2.7) {
        expect(media.y + 0.876 * media.height, "plate's bottom").toBeLessThanOrEqual(size.height + 1)
      }
      expect(media.y + 0.235 * media.height, "cherries").toBeGreaterThanOrEqual(-1)
      await noSidewaysScroll(page)
    })
  }

  test("1440px and below: the opening is where it was (words and photo)", async ({ page }) => {
    // Fixed numbers from the opening before this change, at the page's default headline (FR).
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(home("fr"))
    await hydrated(page)
    const h1 = await box(page.locator("[data-home-hero] h1"))
    const media = await box(page.locator(".home-media"))
    expect(h1.x).toBeCloseTo(80, 0)
    expect(parseFloat(await page.locator("[data-home-hero] h1").evaluate((el) => getComputedStyle(el).fontSize))).toBeCloseTo(77.76, 0)
    expect(media.width).toBeCloseTo(1611, 0) // 179% of the height: the same photo width as before
  })
})

// ───────── Pictures of the opening at rest ─────────

test.describe("opening pictures", () => {
  test.use({ reducedMotion: "reduce" })
  for (const locale of LOCALES) {
    for (const width of [390, 1440, 1600, 1920, 2560]) {
      const height = width === 390 ? 844 : width === 1440 || width === 1600 ? 900 : width === 1920 ? 1080 : 1440
      test(`${locale} ${width}: opening at rest`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.goto(home(locale))
        await expect(hero(page)).toHaveAttribute("data-film", "rest")
        await expect(film(page)).toHaveCount(0)
        await shot(page, `${locale}-opening-${width}.png`)
      })
    }
  }
  test("fr 3440: opening at rest", async ({ page }) => {
    await page.setViewportSize({ width: 3440, height: 1440 })
    await page.goto(home("fr"))
    await expect(hero(page)).toHaveAttribute("data-film", "rest")
    await shot(page, "fr-opening-3440.png")
  })
  for (const width of [1440, 1920, 2560]) {
    const height = width === 1440 ? 900 : width === 1920 ? 1080 : 1440
    test(`fr ${width}: 60-character headline at rest`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto(home("fr"))
      await hydrated(page)
      await page.evaluate((text) => {
        const el = document.querySelector<HTMLElement>("[data-home-hero]")!
        el.dataset.length = "long"
        el.querySelector("h1")!.textContent = text
      }, LONG_HEADLINE)
      await expect(film(page)).toHaveCount(0)
      await shot(page, `fr-opening-long-${width}.png`)
    })
  }
})

// ───────── Pause button ─────────

for (const locale of LOCALES) {
  const names = LABELS[locale]
  const pauseButton = (page: Page) => page.getByRole("button", { name: names.pause, exact: true })
  const playButton = (page: Page) => page.getByRole("button", { name: names.play, exact: true })

  test.describe(`film pause button /${locale}`, () => {
    test("pause stops the film on its frame, a pause longer than 5 seconds stays paused, play goes on from there", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.clock.install()
      await page.goto(home(locale))
      test.skip(!(await canPlayFilm(page)), "this browser cannot play MP4")
      await expect(hero(page)).toHaveAttribute("data-moving", "")

      await expect(pauseButton(page)).toBeVisible()
      await pauseButton(page).click()
      await expect(playButton(page)).toBeVisible()
      await expect.poll(async () => (await filmState(page)).paused).toBe(true)
      const at = (await filmState(page)).t
      expect(at).toBeGreaterThan(0)

      // Eight seconds go by in the page: the stall watch (5 seconds) must not take this for a failed film.
      // runFor fires every one-second tick of the watch, so it counts to 5 if it is going to.
      await page.clock.runFor(8_000)
      await expect(hero(page)).toHaveAttribute("data-film", "playing")
      await expect(playButton(page)).toBeVisible()
      expect(await filmState(page)).toEqual({ paused: true, t: at })

      await playButton(page).click()
      await expect(pauseButton(page)).toBeVisible()
      await expect.poll(async () => (await filmState(page)).t).toBeGreaterThan(at)
      expect((await filmState(page)).paused).toBe(false)
    })

    test("a film that stalls without the button is still given up after 5 seconds: the photo shows", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.clock.install()
      await page.goto(home(locale))
      test.skip(!(await canPlayFilm(page)), "this browser cannot play MP4")
      await expect(hero(page)).toHaveAttribute("data-moving", "")
      // The browser, not the visitor, stops the film (any pause that does not come from the button).
      await film(page).evaluate((v: HTMLVideoElement) => v.pause())
      await expect.poll(async () => (await filmState(page)).paused).toBe(true)
      await page.clock.runFor(8_000)
      await expect(hero(page)).toHaveAttribute("data-film", "rest")
      await expect(page.locator(".home-film-toggle")).toHaveCount(0)
      expect(await page.locator(".home-photo").evaluate((el) => getComputedStyle(el).opacity)).toBe("1")
    })

    test("keyboard: Enter pauses, Space plays, focus stays on the button; Tab from the opening's button reaches it with a visible focus", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(home(locale))
      test.skip(!(await canPlayFilm(page)), "this browser cannot play MP4")
      await expect(hero(page)).toHaveAttribute("data-moving", "")

      await page.locator(".home-cta").focus()
      await page.keyboard.press("Tab")
      await expect(pauseButton(page)).toBeFocused()
      const outline = await pauseButton(page).evaluate((el) => {
        const s = getComputedStyle(el)
        return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) }
      })
      expect(outline.style).not.toBe("none")
      expect(outline.width).toBeGreaterThanOrEqual(2)

      await page.keyboard.press("Enter")
      await expect(playButton(page)).toBeFocused()
      await expect.poll(async () => (await filmState(page)).paused).toBe(true)
      await page.keyboard.press("Space")
      await expect(pauseButton(page)).toBeFocused()
      await expect.poll(async () => (await filmState(page)).paused).toBe(false)
    })

    test("a tap pauses and plays", async ({ browser, baseURL }) => {
      const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
      const page = await context.newPage()
      await page.goto(home(locale))
      test.skip(!(await canPlayFilm(page)), "this browser cannot play MP4")
      await expect(hero(page)).toHaveAttribute("data-moving", "")
      await pauseButton(page).tap()
      await expect(playButton(page)).toBeVisible()
      await expect.poll(async () => (await filmState(page)).paused).toBe(true)
      await playButton(page).tap()
      await expect.poll(async () => (await filmState(page)).paused).toBe(false)
      await context.close()
    })

    for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      test(`${size.width}: at least 44 by 44, readable, and it covers neither the words, the cake nor the menu`, async ({ page }) => {
        await page.setViewportSize(size)
        await page.goto(home(locale))
        test.skip(!(await canPlayFilm(page)), "this browser cannot play MP4")
        await expect(hero(page)).toHaveAttribute("data-moving", "")
        const button = await box(pauseButton(page))
        expect(button.width).toBeGreaterThanOrEqual(44)
        expect(button.height).toBeGreaterThanOrEqual(44)
        expect(button.x).toBeGreaterThanOrEqual(0)
        expect(button.x + button.width).toBeLessThanOrEqual(size.width)

        const media = await box(page.locator(".home-media"))
        const plate = { x: media.x + 0.421 * media.width, y: media.y + 0.235 * media.height, width: 0.3855 * media.width, height: 0.641 * media.height }
        for (const [name, other] of [
          ["headline", await box(page.locator("[data-home-hero] h1"))],
          ["sentence", await box(page.locator("[data-home-hero] p"))],
          ["opening's button", await box(page.locator(".home-cta"))],
          ["menu", await box(page.getByRole("banner"))],
          ["cake", plate],
        ] as const) {
          expect(hits(button, other), `${size.width}: over the ${name}`).toBe(false)
        }

        // The icon's own computed colour on the disc, worst case: the disc lying on a white frame.
        const ratio = await pauseButton(page).evaluate((el) => {
          const lum = (rgb: number[]) => {
            const [R, G, B] = rgb.map((v) => {
              const c = v / 255
              return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
            })
            return 0.2126 * R! + 0.7152 * G! + 0.0722 * B!
          }
          const nums = (css: string) => css.match(/[\d.]+/g)!.map(Number)
          const [r, g, b, a = 1] = nums(getComputedStyle(el).backgroundColor)
          const blend = (c: number) => a * c + (1 - a) * 255
          const disc = lum([blend(r!), blend(g!), blend(b!)])
          const icon = lum(nums(getComputedStyle(el.querySelector("path")!).fill).slice(0, 3))
          return (Math.max(disc, icon) + 0.05) / (Math.min(disc, icon) + 0.05)
        })
        expect(ratio).toBeGreaterThanOrEqual(3)
        await noSidewaysScroll(page)
      })
    }

    test("the button goes when the film ends; focus is not lost; the film ends as before", async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(home(locale))
      test.skip(!(await canPlayFilm(page)), "this browser cannot play MP4")
      await expect(hero(page)).toHaveAttribute("data-moving", "")
      // The film must really end, not stall or fail: record its own `ended` event.
      await film(page).evaluate((v: HTMLVideoElement) => {
        const w = window as unknown as { __filmEnded: boolean; __filmError: boolean }
        w.__filmEnded = false
        w.__filmError = false
        v.addEventListener("ended", () => (w.__filmEnded = true))
        v.addEventListener("error", () => (w.__filmError = true))
      })
      await pauseButton(page).focus()
      await expect(pauseButton(page)).toBeFocused()

      await expect(hero(page)).toHaveAttribute("data-film", "rest", { timeout: 40_000 })
      expect(await page.evaluate(() => (window as unknown as { __filmEnded: boolean }).__filmEnded), "the video fired ended").toBe(true)
      expect(await page.evaluate(() => (window as unknown as { __filmError: boolean }).__filmError), "no error").toBe(false)
      await expect(page.locator(".home-film-toggle")).toHaveCount(0)
      // Focus went to the opening's button, not back to the top of the page.
      await expect(page.locator(".home-cta")).toBeFocused()
      await expect(page.locator(".home-first")).toHaveCSS("opacity", "0")
      expect(await page.locator(".home-photo").evaluate((el) => getComputedStyle(el).opacity)).toBe("1")
    })

    test("a film nobody touches behaves as before: no button needed, it ends on the photo", async ({ page }) => {
      test.setTimeout(90_000)
      await page.goto(home(locale))
      await expect(hero(page)).toHaveAttribute("data-film", "rest", { timeout: 40_000 })
      await expect(film(page)).toHaveCount(0)
    })

    test("a film that cannot load gets no button, not even for a moment", async ({ page }) => {
      await watchToggle(page)
      await page.route("**/home/film.mp4", (route) => route.abort())
      await page.goto(home(locale))
      await expect(hero(page)).toHaveAttribute("data-film", "rest", { timeout: 15_000 })
      await expect(page.locator(".home-film-toggle")).toHaveCount(0)
      expect(await toggleSeen(page), "the button showed at some moment").toBe(false)
    })

    test("refused autoplay gets no button, not even for a moment", async ({ page }) => {
      await watchToggle(page)
      await page.addInitScript(() => {
        HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("blocked", "NotAllowedError"))
      })
      await page.goto(home(locale))
      await expect(hero(page)).toHaveAttribute("data-film", "rest", { timeout: 15_000 })
      await expect(page.locator(".home-film-toggle")).toHaveCount(0)
      expect(await toggleSeen(page), "the button showed at some moment").toBe(false)
    })

    test("the button goes at the end of the film even if the finished photo is broken", async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.route(/finished\.jpg/, (route) => route.abort())
      await page.goto(home(locale))
      test.skip(!(await canPlayFilm(page)), "this browser cannot play MP4")
      await expect(hero(page)).toHaveAttribute("data-moving", "")
      await film(page).evaluate((v: HTMLVideoElement) => {
        const w = window as unknown as { __filmEnded: boolean }
        w.__filmEnded = false
        v.addEventListener("ended", () => (w.__filmEnded = true))
      })
      await expect(pauseButton(page)).toBeVisible()
      await expect.poll(() => page.evaluate(() => (window as unknown as { __filmEnded: boolean }).__filmEnded), { timeout: 40_000 }).toBe(true)
      await expect(page.locator(".home-film-toggle")).toHaveCount(0)
    })
  })
}

test.describe("no button without a film", () => {
  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" })
    test("never shows, not even for a moment", async ({ page }) => {
      await watchToggle(page)
      await page.goto(home("fr"))
      await expect(hero(page)).toHaveAttribute("data-film", "rest")
      await expect(page.locator(".home-film-toggle")).toHaveCount(0)
      expect(await toggleSeen(page)).toBe(false)
    })
  })

  test("data saver: no film asked for, no button", async ({ page }) => {
    const asked: string[] = []
    page.on("request", (req) => {
      if (req.url().includes("film.mp4")) asked.push(req.url())
    })
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true })
    })
    await page.goto(home("en"))
    await expect(hero(page)).toHaveAttribute("data-film", "rest")
    await expect(page.locator(".home-film-toggle")).toHaveCount(0)
    expect(asked).toEqual([])
  })
})

test.describe("film pictures: paused, with its button", () => {
  for (const width of [390, 1440]) {
    test(`fr ${width}: film paused`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await page.goto(home("fr"))
      test.skip(!(await canPlayFilm(page)), "this browser cannot play MP4")
      await expect(hero(page)).toHaveAttribute("data-moving", "")
      await page.getByRole("button", { name: LABELS.fr.pause, exact: true }).click()
      await expect(page.getByRole("button", { name: LABELS.fr.play, exact: true })).toBeVisible()
      await expect.poll(async () => (await filmState(page)).paused).toBe(true)
      await shot(page, `fr-film-paused-${width}.png`)
    })
  }
})

// ───────── After payment ─────────

const AFTER = {
  fr: { success: "/fr/commande/merci", cancelled: "/fr/commande/annulee" },
  en: { success: "/en/checkout/success", cancelled: "/en/checkout/cancelled" },
}
const RELEASE = "**/api/checkout/release"
const releaseOk = (route: import("@playwright/test").Route) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { released: 1 } }) })

test.describe("pages after payment", () => {
  for (const locale of LOCALES) {
    for (const kind of ["success", "cancelled"] as const) {
      for (const width of [390, 1440]) {
        test(`${locale} ${kind} at ${width}: the class pages' column, type and button; one heading, no extras`, async ({ page }) => {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
          await page.route(RELEASE, releaseOk)
          const response = await page.goto(AFTER[locale][kind])
          expect(response?.status()).toBe(200)
          await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
          const main = page.getByRole("main")
          await expect(main.locator("h1.cls-title")).toHaveCount(1)
          // After payment there is a second, quieter link to the account; the main button stays the only a.cls-cta.
          await expect(main.getByRole("link")).toHaveCount(kind === "success" ? 2 : 1)
          await expect(main.locator("a.cls-cta")).toHaveAttribute("href", locale === "fr" ? "/fr/cours" : "/en/courses")
          if (kind === "success") await expect(main.locator("[data-after-payment-account]")).toHaveAttribute("href", locale === "fr" ? "/fr/compte" : "/en/account")
          await expect(main.locator("svg, img, canvas, button")).toHaveCount(0)
          if (kind === "cancelled") await expect(main.getByRole("status")).toContainText(locale === "fr" ? /libérées/ : /released/)

          // Same left edge as the footer, which shares the page column; the button is the class pages' own.
          const [h1, footer, cta] = [await box(page.locator("h1")), await box(page.locator(".site-footer-head")), await box(main.locator("a.cls-cta"))]
          // The footer's column and the pages' column are checked against each other from 1440px, as in w6-06.
          if (width >= 1440) expect(Math.abs(h1.x - footer.x)).toBeLessThanOrEqual(1)
          expect(Math.abs(cta.x - h1.x)).toBeLessThanOrEqual(1)
          expect(cta.height).toBeGreaterThanOrEqual(44)
          await noSidewaysScroll(page)
          await page.evaluate(() => document.fonts.ready)
          await shot(page, `${locale}-${kind}-${width}.png`)
        })
      }
    }

    test(`${locale}: titles and noindex are as before`, async ({ page }) => {
      await page.route(RELEASE, releaseOk)
      await page.goto(AFTER[locale].success)
      await expect(page).toHaveTitle(locale === "fr" ? /Paiement reçu/ : /Payment received/)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
      await page.goto(AFTER[locale].cancelled)
      await expect(page).toHaveTitle(locale === "fr" ? /Paiement annulé/ : /Payment cancelled/)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
    })

    test(`${locale}: cancelled releases once; releasing, released and failed are each a readable, announced status`, async ({ page }) => {
      const text = {
        fr: { releasing: /Libération de vos places/, released: /Vos places ont été libérées/, failed: /Impossible de libérer vos places/ },
        en: { releasing: /Releasing your seats/, released: /Your seats have been released/, failed: /could not release your seats/ },
      }[locale]
      let calls = 0
      let letGo!: () => void
      const held = new Promise<void>((resolve) => {
        letGo = resolve
      })
      await page.route(RELEASE, async (route) => {
        calls += 1
        await held
        await releaseOk(route)
      })
      await page.goto(AFTER[locale].cancelled)
      const status = page.getByRole("status")
      await expect(status).toHaveText(text.releasing)
      await expect(status).toHaveAttribute("aria-live", "polite")
      letGo()
      await expect(status).toHaveText(text.released)
      expect(calls).toBe(1)

      await page.unroute(RELEASE)
      await page.route(RELEASE, (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }))
      await page.goto(AFTER[locale].cancelled)
      await expect(page.getByRole("status")).toHaveText(text.failed)
    })
  }
})

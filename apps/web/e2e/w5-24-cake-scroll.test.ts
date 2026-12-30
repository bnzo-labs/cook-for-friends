import { expect, test, type Page } from "./fixtures"
import en from "../src/i18n/messages/en.json"

/**
 * W5-24 cake scroll draft page (/fr/experience, /en/experience).
 * Needs the app + its database (classes are loaded from Payload), like the other storefront specs.
 * Screenshots go to test-results/ (uploaded with the playwright-report artifact).
 */

const PATHS = { fr: "/fr/experience", en: "/en/experience" } as const
const FRAME_COUNT = 848
const FPS = 30
const HOLD_AT = 0.97
const lastTime = (FRAME_COUNT - 1 + 0.5) / FPS

/**
 * The test browser may not decode H.264. The page picks MP4 unless the device decodes AV1 well,
 * so in that case we report AV1 as supported and the page uses the WebM files instead.
 */
async function preferWebmIfMp4Unplayable(page: Page): Promise<void> {
  const canPlayMp4 = await page.evaluate(
    () => document.createElement("video").canPlayType('video/mp4; codecs="avc1.640028"') !== "",
  )
  if (canPlayMp4) return
  test.info().annotations.push({
    type: "note",
    description: "This browser cannot decode the MP4: the test serves the WebM path instead.",
  })
  await page.addInitScript(() => {
    navigator.mediaCapabilities.decodingInfo = async () =>
      ({ supported: true, smooth: true, powerEfficient: true }) as MediaCapabilitiesDecodingInfo
  })
}

async function open(page: Page, locale: "fr" | "en"): Promise<void> {
  // Probe on a blank page first so the init script is in place before the page's own scripts run.
  await page.goto("about:blank")
  await preferWebmIfMp4Unplayable(page)
  const res = await page.goto(PATHS[locale])
  expect(res?.status()).toBe(200)
}

/** Scroll so the scene is at `progress` (0..1 of its range; 1 = last picture, classes still off screen). */
async function scrollToProgress(page: Page, progress: number): Promise<void> {
  await page.evaluate((p) => {
    const track = document.querySelector<HTMLElement>('[data-testid="cake-track"]')!
    const stage = document.querySelector<HTMLElement>('[data-testid="cake-stage"]')!
    const pinned = parseFloat(getComputedStyle(stage).top)
    const range = track.offsetHeight - stage.offsetHeight
    const trackTop = track.getBoundingClientRect().top + scrollY
    window.scrollTo(0, trackTop - pinned + p * range)
  }, progress)
}

/** Current scene progress (0..1), measured the way the page measures it. */
async function progressNow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const track = document.querySelector<HTMLElement>('[data-testid="cake-track"]')!
    const stage = document.querySelector<HTMLElement>('[data-testid="cake-stage"]')!
    const pinned = parseFloat(getComputedStyle(stage).top) || 0
    const range = track.offsetHeight - stage.offsetHeight
    return Math.min(1, Math.max(0, (pinned - track.getBoundingClientRect().top) / range))
  })
}

/** Scroll progress at which picture `n` (of 848) is shown. */
const progressOfFrame = (n: number): number => (n / (FRAME_COUNT - 1)) * HOLD_AT

async function waitForFrame(page: Page, index: number): Promise<void> {
  const target = (index + 0.5) / FPS
  await expect
    .poll(
      () => page.evaluate(() => document.querySelector<HTMLVideoElement>("video")!.currentTime),
      { timeout: 20_000, message: `video should show frame ${index}` },
    )
    .toBeCloseTo(target, 1)
}

for (const locale of ["fr", "en"] as const) {
  test(`loads in ${locale}, is not indexed, one h1, not linked`, async ({ page }) => {
    await open(page, locale)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /nofollow/)
    await expect(page.locator("h1")).toHaveCount(1)
    // The start picture is in the server HTML.
    const html = await (await page.request.get(PATHS[locale])).text()
    expect(html).toContain("/scroll/cake-v1/wide-start.webp")
    // Nothing links to the page. The language switcher (links with hreflang) points to this very page
    // in the other language, which is correct, so it is the only thing left out.
    await expect(
      page.locator('header a[href*="experience"]:not([hreflang]), footer a[href*="experience"]:not([hreflang])'),
    ).toHaveCount(0)
    // From another page, no link in the header or footer goes to it at all.
    await page.goto(`/${locale}/courses`)
    await expect(page.locator("header").first()).toBeVisible()
    await expect(page.locator('header a[href*="experience"], footer a[href*="experience"]')).toHaveCount(0)
    const sitemap = await page.request.get("/sitemap.xml")
    expect(await sitemap.text()).not.toContain("experience")
  })
}

test("scrolling to the end reaches the last picture before the classes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, "en")
  await waitForFrame(page, 0)
  await scrollToProgress(page, 1)
  await waitForFrame(page, FRAME_COUNT - 1)
  expect(await page.evaluate(() => document.querySelector<HTMLVideoElement>("video")!.currentTime)).toBeCloseTo(
    lastTime,
    1,
  )
  // Classes start right below the last picture.
  const top = await page.locator("#classes").evaluate((el) => el.getBoundingClientRect().top)
  const viewport = page.viewportSize()!.height
  expect(top).toBeGreaterThanOrEqual(viewport - 4)
  expect(top).toBeLessThanOrEqual(viewport + 4)
  // And back up plays it backwards.
  await scrollToProgress(page, 0)
  await waitForFrame(page, 0)
})

test("a phone-shaped screen gets the tall video, a wide one the wide video", async ({ page }) => {
  const urls: string[] = []
  page.on("request", (r) => {
    if (/\/scroll\/cake-v1\/(wide|tall)\.(mp4|webm)/.test(r.url())) urls.push(r.url())
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, "en")
  await expect.poll(() => urls.length).toBeGreaterThan(0)
  expect(urls.every((u) => u.includes("/tall."))).toBe(true)
  // Turn the device: the other shape loads and the scene stays at the same moment.
  const frame = Math.round((0.5 / HOLD_AT) * (FRAME_COUNT - 1))
  await scrollToProgress(page, 0.5)
  await waitForFrame(page, frame)
  // No second scrollToProgress after turning: the page itself must keep the moment.
  await page.setViewportSize({ width: 844, height: 390 })
  await expect.poll(() => urls.some((u) => u.includes("/wide."))).toBe(true)
  await expect.poll(() => progressNow(page), { timeout: 10_000 }).toBeCloseTo(0.5, 1)
  await waitForFrame(page, frame)
  // And back to portrait.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => progressNow(page), { timeout: 10_000 }).toBeCloseTo(0.5, 1)
  await waitForFrame(page, frame)
})

test("reduced motion: final still only, one screen, no video download", async ({ page }) => {
  const videos: string[] = []
  page.on("request", (r) => {
    if (/\.(mp4|webm)(\?|$)/.test(r.url())) videos.push(r.url())
  })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page, "en")
  await page.waitForLoadState("networkidle")
  expect(videos).toEqual([])
  await expect
    .poll(() => page.locator('[data-testid="cake-still"]').evaluate((img) => (img as HTMLImageElement).currentSrc))
    .toMatch(/wide-end\.webp$/)
  const { stage, viewport } = await page.evaluate(() => ({
    stage: document.querySelector<HTMLElement>('[data-testid="cake-track"]')!.offsetHeight,
    viewport: innerHeight,
  }))
  expect(stage).toBeLessThanOrEqual(viewport)
})

test("a failed video leaves the still and the classes reachable", async ({ page }) => {
  await page.route(/\/scroll\/cake-v1\/(wide|tall)\.(mp4|webm)/, (route) => route.abort())
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(PATHS.en)
  await expect(page.locator('[data-testid="cake-track"]')).toHaveAttribute("data-failed", "")
  await expect(page.locator('[data-testid="cake-still"]')).toBeVisible()
  // The scene shrinks to one screen when the video fails.
  const { track, viewport } = await page.evaluate(() => ({
    track: document.querySelector<HTMLElement>('[data-testid="cake-track"]')!.offsetHeight,
    viewport: innerHeight,
  }))
  expect(track).toBeLessThanOrEqual(viewport)
  await page.locator("#classes h1").scrollIntoViewIfNeeded()
  await expect(page.locator("#classes h1")).toBeInViewport()
})

test("the skip link jumps to the classes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, "en")
  const skip = page.locator('a[href="#classes"]')
  await skip.focus()
  await expect(skip).toBeInViewport()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/#classes$/)
  await expect(page.locator("#classes h1")).toBeInViewport()
})

test("no sideways scroll at common widths", async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    await open(page, "fr")
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, `width ${width}`).toBeLessThanOrEqual(0)
  }
})

// Frame shares are estimates of where each part of the sequence sits; the screenshots show what was actually there.
const SHOTS = [
  { name: "start", p: 0 },
  { name: "burst", p: 0.2 },
  { name: "slice", p: progressOfFrame(440) },
  { name: "tres-leches", p: progressOfFrame(760) },
  { name: "last", p: 1 },
] as const

for (const width of [390, 1440]) {
  test(`screenshots at ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await open(page, "fr")
    for (const shot of SHOTS) {
      await scrollToProgress(page, shot.p)
      await waitForFrame(page, Math.round(Math.min(1, shot.p / HOLD_AT) * (FRAME_COUNT - 1)))
      await page.waitForTimeout(400)
      await page.screenshot({ path: testInfo.outputPath(`w5-24-${width}-${shot.name}.png`) })
    }
    // Transition: last picture in the top half, classes heading in the bottom half.
    await page.evaluate(() => {
      const h1 = document.querySelector<HTMLElement>("#classes h1")!
      scrollBy(0, h1.getBoundingClientRect().top - innerHeight * 0.6)
    })
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`w5-24-${width}-transition.png`) })
    // Classes: scroll to the heading so the top of the section shows.
    await page.locator("#classes h1").scrollIntoViewIfNeeded()
    await page.evaluate(() => {
      const h1 = document.querySelector<HTMLElement>("#classes h1")!
      scrollBy(0, h1.getBoundingClientRect().top - 96)
    })
    await page.screenshot({ path: testInfo.outputPath(`w5-24-${width}-classes.png`) })
  })
}

test("class prices show the taxes label the same way as the courses page", async ({ page }) => {
  const label = en.storefront.courses.taxes
  const hasLabel = async (path: string): Promise<boolean> => {
    const html = await (await page.request.get(path)).text()
    return html.includes(label)
  }
  expect(await hasLabel("/en/experience")).toBe(await hasLabel("/en/courses"))
})

test("scroll media is served with a one-year immutable cache header", async ({ page }) => {
  for (const file of ["wide-start.webp", "wide.mp4"]) {
    const res = await page.request.head(`/scroll/cake-v1/${file}`)
    expect(res.status(), file).toBe(200)
    expect(res.headers()["cache-control"], file).toBe("public, max-age=31536000, immutable")
  }
})

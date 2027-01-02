import { expect, test, type Page } from "./fixtures"

const { E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD } = process.env

/**
 * W6-11c: filters with counts on Courses and Comments, and values a person can read on Discount
 * codes, Courses and Lessons. Payload's own title and labels show for a moment before ours: every
 * check waits (`toHaveText`, `toContainText`, `toHaveCount`, `expect.poll`), never one read. Needs a
 * seeded database and staff login, so only CI runs it. Dates are compared in America/Toronto, the
 * zone the admin shows, so a test passes at any hour in a UTC runner.
 */

type Lang = "es" | "en"

async function login(page: Page, baseURL: string, lang: Lang = "en") {
  await page.context().addCookies([{ name: "payload-lng", value: lang, url: baseURL }])
  await page.goto("/admin/login")
  await page.locator("input#field-email").fill(E2E_STAFF_EMAIL!)
  await page.locator("input#field-password").fill(E2E_STAFF_PASSWORD!)
  await page.locator("form button[type=submit]").click()
  await page.waitForURL(/\/admin(\/)?$/, { timeout: 20_000 })
}

const tabs = (page: Page) => page.locator(".cff-listhead__filters button")
const current = (page: Page) => page.locator(".cff-listhead__filters button.is-current")
const cells = (page: Page, name: string) => page.locator(`.collection-list table tbody td.cell-${name}`)
const rows = (page: Page) => page.locator(".collection-list table tbody tr")
const countOf = async (page: Page, index: number) => Number(((await tabs(page).nth(index).textContent()) ?? "").match(/(\d+)\s*$/)?.[1] ?? Number.NaN)

const DEFAULT_COLUMNS = JSON.stringify(["code", "kind", "value", "active", "expiresAt"])

/** A day as the admin writes it for another year: "Jun 15, 2099" / "15 jun 2099", computed in Montréal time. */
function dayInToronto(iso: string, lang: Lang): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso))
  return new Intl.DateTimeFormat(lang === "en" ? "en-CA" : "es-419", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" })
    .format(new Date(`${parts}T12:00:00Z`))
    .replace(".", "")
}

/** Two discount codes made through the API and removed afterwards. */
async function withCodes(page: Page, baseURL: string, run: (codes: { percent: string; amount: string; expires: string }) => Promise<void>) {
  const headers = { Origin: new URL(baseURL).origin }
  const tag = crypto.randomUUID().slice(0, 8).toUpperCase()
  const percent = `E2EPCT${tag}`
  const amount = `E2EAMT${tag}`
  const expires = `${new Date().getUTCFullYear() + 1}-06-15T16:00:00.000Z`
  const ids: (string | number)[] = []
  try {
    for (const data of [
      { code: percent, kind: "percent", value: 10, active: true },
      { code: amount, kind: "amount", value: 11000, active: false, expiresAt: expires },
    ]) {
      const res = await page.request.post("/api/discount-codes", { data, headers })
      expect(res.ok(), `create ${data.code}`).toBe(true)
      ids.push(((await res.json()) as { doc: { id: string | number } }).doc.id)
    }
    await run({ percent, amount, expires })
  } finally {
    for (const id of ids) await page.request.delete(`/api/discount-codes/${id}`, { headers })
  }
}

test.describe("admin lists: filters with counts, values a person can read", () => {
  test.skip(!E2E_STAFF_EMAIL || !E2E_STAFF_PASSWORD, "needs seeded staff creds")

  test("Courses: one row of filters, each with a count", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/admin/collections/courses")
    await expect(tabs(page)).toHaveCount(4)
    await expect(tabs(page).nth(0)).toHaveText(/^All \d+$/)
    await expect(tabs(page).nth(1)).toHaveText(/^Draft \d+$/)
    await expect(tabs(page).nth(2)).toHaveText(/^Published \d+$/)
    await expect(tabs(page).nth(3)).toHaveText(/^Archived \d+$/)
    await tabs(page).nth(1).click()
    await expect(page).toHaveURL(/where%5Bstatus%5D%5Bequals%5D=draft/)
    await expect(current(page)).toHaveText(/^Draft \d+$/)
  })

  test("Comments opens on the waiting ones, and All shows every comment", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.goto("/admin/collections/comments")
    await expect(page).toHaveURL(/where%5Bstatus%5D%5Bequals%5D=pending/)
    await expect(current(page)).toHaveText(/^Waiting \d+$/)
    await expect(tabs(page)).toHaveCount(4)
    await tabs(page).nth(0).click()
    await expect(page).toHaveURL(/where%5Bstatus%5D%5Bexists%5D=true/)
    // Choosing All stays on All: it does not bounce back to the waiting ones.
    await expect(current(page)).toHaveText(/^All \d+$/)
    await expect(page).toHaveURL(/exists/)
    // No language row on a list with no translated text.
    await expect(page.locator(".template-default .app-header")).toBeHidden()
  })

  test("a status filter from Payload's own menu marks that tab, and a tab replaces it", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    const nested = "where[or][0][and][0][status][equals]=approved"
    await page.goto(`/admin/collections/comments?${nested}`)
    await expect(current(page)).toHaveText(/^Approved \d+$/)
    // Another filter next to it: no tab is marked.
    await page.goto(`/admin/collections/comments?${nested}&where[or][0][and][1][body][like]=a`)
    await expect(tabs(page)).toHaveCount(4)
    await expect(current(page)).toHaveCount(0)
    // Choosing a tab leaves one status filter, not two.
    await page.goto(`/admin/collections/comments?${nested}`)
    await tabs(page).nth(1).click()
    await expect(current(page)).toHaveText(/^Waiting \d+$/)
    await expect.poll(() => new URL(page.url()).search.match(/status/g)?.length ?? 0).toBe(1)
  })

  test("the link from Needs you keeps working and marks no tab", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await page.goto("/admin/collections/courses?where[and][0][status][equals]=published&where[and][1][stripeSyncStatus][equals]=error")
    await expect(tabs(page)).toHaveCount(4)
    await expect(current(page)).toHaveCount(0)
  })

  for (const lang of ["en", "es"] as const) {
    test(`the tab counts equal the rows of each tab (${lang})`, async ({ page, baseURL }) => {
      test.setTimeout(120_000)
      await login(page, baseURL!, lang)
      const headers = { Origin: new URL(baseURL!).origin }
      let courseId: string | number | undefined
      try {
        // A published course whose newest draft is Archived: the list reads the draft, so must the count.
        const made = await page.request.post("/api/courses", {
          headers,
          data: { _status: "published", status: "published", title: `E2E counts ${crypto.randomUUID().slice(0, 8)}`, slug: `e2e-counts-${crypto.randomUUID()}`, format: "online", price: 5000 },
        })
        expect(made.ok(), "create course").toBe(true)
        courseId = ((await made.json()) as { doc: { id: string | number } }).doc.id
        const draft = await page.request.patch(`/api/courses/${courseId}?draft=true`, { headers, data: { status: "archived" } })
        expect(draft.ok(), "archive as draft").toBe(true)

        for (const [slug, values] of [
          ["courses", ["draft", "published", "archived"]],
          ["comments", ["pending", "approved", "rejected"]],
        ] as const) {
          await page.goto(`/admin/collections/${slug}?limit=100&where[status][exists]=true`)
          await expect(tabs(page)).toHaveCount(4)
          await expect(current(page)).toHaveText(/\d+$/)
          const all = await countOf(page, 0)
          await expect(rows(page).or(page.locator(".collection-list .no-results"))).not.toHaveCount(0)
          if (all <= 100) await expect(rows(page)).toHaveCount(all)
          for (const [i, value] of values.entries()) {
            await page.goto(`/admin/collections/${slug}?limit=100&where[status][equals]=${value}`)
            await expect(current(page)).toHaveText(/\d+$/)
            const n = await countOf(page, i + 1)
            if (n === 0) await expect(rows(page)).toHaveCount(0)
            else await expect(rows(page)).toHaveCount(n)
          }
        }
        // The course of this test counts under Archived.
        await page.goto("/admin/collections/courses?limit=100&where[status][equals]=archived")
        await expect(page.locator(".collection-list table tbody").getByText(/E2E counts/)).toHaveCount(1)
      } finally {
        if (courseId !== undefined) await page.request.delete(`/api/courses/${courseId}`, { headers })
        // Payload saves the page size for the user: put it back.
        await page.goto("/admin/collections/courses?limit=10")
        await page.goto("/admin/collections/comments?limit=10")
      }
    })
  }

  test("Discount codes: amounts, percents, Yes / No and the expiry day, never raw values", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await withCodes(page, baseURL!, async ({ percent, amount, expires }) => {
      await page.goto("/admin/collections/discount-codes?limit=100")
      const pct = rows(page).filter({ hasText: percent })
      const amt = rows(page).filter({ hasText: amount })
      await expect(pct.locator("td.cell-value")).toHaveText("10%")
      await expect(pct.locator("td.cell-active")).toHaveText("Yes")
      await expect(amt.locator("td.cell-value")).toHaveText("$110.00")
      await expect(amt.locator("td.cell-active")).toHaveText("No")
      await expect(amt.locator("td.cell-expiresAt")).toHaveText(dayInToronto(expires, "en"))
      await expect(page.locator(".collection-list table tbody")).not.toContainText(/\b(true|false)\b/)
      await expect(page.locator(".collection-list table tbody")).not.toContainText("11000")
      // Same text size as the other columns, and never broken across lines.
      const size = (loc: ReturnType<Page["locator"]>) => loc.evaluate((el) => getComputedStyle(el).fontSize)
      expect(await size(amt.locator("td.cell-expiresAt span"))).toBe(await size(amt.locator("td.cell-kind")))
    })
  })

  test("Discount codes in Spanish: the expiry day in Spanish, Yes / No as Sí / No", async ({ page, baseURL }) => {
    await login(page, baseURL!, "es")
    await withCodes(page, baseURL!, async ({ percent, amount, expires }) => {
      await page.goto("/admin/collections/discount-codes?limit=100")
      await expect(rows(page).filter({ hasText: percent }).locator("td.cell-active")).toHaveText("Sí")
      await expect(rows(page).filter({ hasText: amount }).locator("td.cell-expiresAt")).toHaveText(dayInToronto(expires, "es"))
    })
  })

  test("a column moved to the front still opens the record", async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await withCodes(page, baseURL!, async ({ percent }) => {
      try {
        for (const first of ["value", "active", "expiresAt"]) {
          const columns = JSON.stringify([first, "code"])
          await page.goto(`/admin/collections/discount-codes?limit=100&columns=${encodeURIComponent(columns)}`)
          const row = rows(page).filter({ hasText: percent })
          await expect(row).toHaveCount(1)
          await expect(row.locator("td").first().locator("a")).toHaveAttribute("href", /\/admin\/collections\/discount-codes\/\d+/)
        }
        await page.goto(`/admin/collections/courses?columns=${encodeURIComponent(JSON.stringify(["priceDollars", "title"]))}`)
        await expect(rows(page).first().locator("td").first().locator("a")).toHaveAttribute("href", /\/admin\/collections\/courses\/\d+/)
        await page.goto(`/admin/collections/lessons?columns=${encodeURIComponent(JSON.stringify(["isPreview", "title"]))}`)
        await expect(rows(page).first().locator("td").first().locator("a")).toHaveAttribute("href", /\/admin\/collections\/lessons\/\d+/)
      } finally {
        await page.goto(`/admin/collections/discount-codes?columns=${encodeURIComponent(DEFAULT_COLUMNS)}`)
        await page.goto(`/admin/collections/courses?columns=${encodeURIComponent(JSON.stringify(["title", "format", "priceDollars", "status"]))}`)
        await page.goto(`/admin/collections/lessons?columns=${encodeURIComponent(JSON.stringify(["title", "course", "order", "isPreview"]))}`)
      }
    })
  })

  test("Courses show exact prices in Spanish and English, and never split one", async ({ page, baseURL }) => {
    for (const [lang, width] of [["es", 320], ["en", 390]] as const) {
      await login(page, baseURL!, lang)
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/admin/collections/courses?limit=100")
      const sourdough = rows(page).filter({ hasText: /Sourdough bread|Pain au levain/ })
      await expect(sourdough.locator("td.cell-priceDollars")).toHaveText("$110.00")
      // One line: the price is no taller than a line of text.
      const box = await sourdough.locator("td.cell-priceDollars span").boundingBox()
      const line = await sourdough.locator("td.cell-priceDollars span").evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) || 24)
      expect(box!.height).toBeLessThanOrEqual(line + 2)
    }
  })

  test("Lessons: labels in Spanish, each course one block, order going up inside it", async ({ page, baseURL }) => {
    await login(page, baseURL!, "es")
    await page.goto("/admin/collections/lessons?limit=100")
    for (const name of [/^Título$/, /^Orden$/, /^Vista previa gratuita$/]) {
      await expect(page.locator(".collection-list th").filter({ hasText: name })).toHaveCount(1)
    }
    await expect(cells(page, "isPreview").first()).toHaveText(/^(Sí|No)$/)
    await expect
      .poll(async () => {
        const list = await rows(page).evaluateAll((trs) =>
          trs.map((tr) => ({
            course: tr.querySelector("td.cell-course")?.textContent ?? "",
            order: Number(tr.querySelector("td.cell-order")?.textContent ?? "0"),
          })),
        )
        if (list.length === 0) return false
        const seen = new Set<string>()
        return list.every((r, i) => {
          const same = i > 0 && list[i - 1]!.course === r.course
          if (!same) {
            if (seen.has(r.course)) return false // the course came back after another one
            seen.add(r.course)
            return true
          }
          return list[i - 1]!.order <= r.order
        })
      })
      .toBe(true)
  })

  test("Comments show the date like Orders, in both languages", async ({ page, baseURL }) => {
    for (const lang of ["en", "es"] as const) {
      await login(page, baseURL!, lang)
      await page.goto("/admin/collections/comments?where[status][exists]=true&limit=100")
      await expect(page.locator(".collection-list th").filter({ hasText: lang === "en" ? /^Date$/ : /^Fecha$/ })).toHaveCount(1)
      const first = cells(page, "createdAt").first()
      if ((await rows(page).count()) > 0) await expect(first).not.toHaveText(/\d{1,2}(st|nd|rd|th|º)|\d:\d{2}/)
    }
  })

  test("the status tabs stay on one line at every width, in Spanish and English", async ({ page, baseURL }) => {
    test.setTimeout(240_000)
    for (const lang of ["es", "en"] as const) {
      await login(page, baseURL!, lang)
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        for (const path of ["courses", "comments"]) {
          await page.goto(`/admin/collections/${path}?where[status][exists]=true`)
          await expect(tabs(page)).toHaveCount(4)
          const tops = () => tabs(page).evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size)
          await expect.poll(tops, { message: `${path} ${lang} ${width}px` }).toBe(1)
          await expect
            .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: `${path} ${lang} ${width}px page` })
            .toBeLessThanOrEqual(0)
        }
      }
    }
  })

  test("no sideways scroll on the four lists at every width", async ({ page, baseURL }) => {
    test.setTimeout(180_000)
    await login(page, baseURL!)
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const path of ["courses", "comments", "discount-codes", "lessons"]) {
        await page.goto(`/admin/collections/${path}`)
        await expect(page.locator(".collection-list").first()).toBeVisible()
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: `${path} at ${width}px` })
          .toBeLessThanOrEqual(0)
      }
    }
  })
})

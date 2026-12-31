import AxeBuilder from "@axe-core/playwright"
import type { Payload } from "payload"

import { getTestPayload, uid } from "../test/integration"
import { makeCourse } from "../test/fixtures"
import { grantCourse, makeNamedCustomer, makePaidOrder, makeSeat, mintLoginToken } from "../test/portal-fixtures"
import { expect, test, type Page } from "./fixtures"

/**
 * W6-07a: sign in and the customer's classes, in the look of the public site.
 * Same throwaway-database contract as the other portal tests. Pictures land in
 * test-results/w6-07a/ (CI uploads that folder) at 390 and 1440 px, in French and English.
 */
test.skip(!process.env.TEST_DATABASE_URL, "needs a throwaway DB branch (local / CI)")

const HOUR = 3_600_000
const LONG_CLASS = "Les grands classiques de la pâtisserie française, niveau avancé !"
const LONG_GUEST = "Bartholomew-Alexandrine Featherstonehaugh"
/** 60 characters and no space: it has to wrap inside the cancel dialog. */
const NO_SPACE_GUEST = "Abcdefghij".repeat(6)
const LONG_EMAIL =`a-very-long-address-for-a-layout-check-${"x".repeat(24)}@example.com`

type Loc = "fr" | "en"
const LOCALES: Loc[] = ["fr", "en"]
const P = {
  login: { fr: "/fr/connexion", en: "/en/auth/login" },
  verify: { fr: "/fr/connexion/verifier", en: "/en/auth/verify" },
  account: { fr: "/fr/compte", en: "/en/account" },
  sessions: { fr: "/fr/compte/sessions", en: "/en/account/sessions" },
  history: { fr: "/fr/compte/historique", en: "/en/account/history" },
} as const
const T = {
  fr: { title: "Mes cours", you: "Vous", cancelled: "Annulée", present: "Présent·e", online: "En ligne", menu: "Menu du compte", out: "Déconnexion" },
  en: { title: "My classes", you: "You", cancelled: "Cancelled", present: "Attended", online: "Online", menu: "Account menu", out: "Sign out" },
} as const

let payload: Payload
const w = {} as {
  one: { buyer: { id: number }; seat: { id: number } }
  three: { buyer: { id: number }; guest: { id: number }; seats: { id: number }[]; online: { title: string } }
  twoOrders: { buyer: { id: number } }
  cancelled: { buyer: { id: number }; guestSeat: { id: number } }
  past: { buyer: { id: number } }
  empty: { id: number }
  same: { buyer: { id: number } }
  real: Record<Loc, { buyer: { id: number }; ana: { id: number }; bo: { id: number }; own: { id: number } }>
  /** A real order with two guests called the same and two without a name, per language. */
  dup: Record<Loc, { buyer: { id: number }; alex: [{ id: number }, { id: number }]; none: [{ id: number }, { id: number }] }>
}

/** A class on its own date, with an address and a map link. */
async function makeClass(title: string, hoursAhead: number) {
  const course = await payload.create({
    collection: "courses",
    data: { title, slug: `w607a-${uid()}`, format: "in_person", price: 5000, status: "published", _status: "published" },
  })
  const start = new Date(Date.now() + hoursAhead * HOUR)
  const session = await payload.create({
    collection: "sessions",
    data: {
      course: course.id,
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 3 * HOUR).toISOString(),
      capacity: 6,
      status: "scheduled",
      location: { name: "Studio Test", address: "123 rue de l'Exemple", city: "Laval", mapsUrl: "https://maps.example.com/studio" },
    },
  })
  return { course, session }
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  payload = await getTestPayload()

  // One buyer, one class, one seat (the long class name).
  const a = await makeClass(LONG_CLASS, 96)
  const buyerA = await makeNamedCustomer(payload, { firstName: "Alma", lastName: "Solo" })
  const orderA = await makePaidOrder(payload, buyerA.id, a.course, { sessionId: a.session.id })
  const seatA = await makeSeat(payload, { sessionId: a.session.id, customerId: buyerA.id, orderId: orderA.id, index: 0 })
  w.one = { buyer: buyerA, seat: seatA }

  // A buyer with two guests (one with a very long name) and an online course.
  const b = await makeClass("Pâtes fraîches", 120)
  const online = await makeCourse(payload, "online")
  const buyerB = await makeNamedCustomer(payload, { firstName: "Bea", lastName: "Buyer" })
  const gus = await makeNamedCustomer(payload, { firstName: "Gus", lastName: "Guest" })
  const gia = await makeNamedCustomer(payload, { firstName: "Gia", lastName: "Guest" })
  const orderB = await makePaidOrder(payload, buyerB.id, b.course, { quantity: 3, sessionId: b.session.id })
  const seatsB = [
    await makeSeat(payload, { sessionId: b.session.id, customerId: buyerB.id, orderId: orderB.id, index: 0 }),
    await makeSeat(payload, { sessionId: b.session.id, customerId: gus.id, orderId: orderB.id, index: 1, attendeeName: LONG_GUEST }),
    await makeSeat(payload, { sessionId: b.session.id, customerId: gia.id, orderId: orderB.id, index: 2, attendeeName: "Gia Guest" }),
  ]
  await grantCourse(payload, buyerB.id, online.id)
  w.three = { buyer: buyerB, guest: gus, seats: seatsB, online }

  // Two orders for the same class: one row, each seat on its own line.
  const c = await makeClass("Macarons", 150)
  const buyerC = await makeNamedCustomer(payload, { firstName: "Cleo", lastName: "Twice" })
  const friend = await makeNamedCustomer(payload, { firstName: "Fay", lastName: "Friend" })
  const order1 = await makePaidOrder(payload, buyerC.id, c.course, { sessionId: c.session.id })
  const order2 = await makePaidOrder(payload, buyerC.id, c.course, { sessionId: c.session.id })
  await makeSeat(payload, { sessionId: c.session.id, customerId: buyerC.id, orderId: order1.id, index: 0 })
  await makeSeat(payload, { sessionId: c.session.id, customerId: friend.id, orderId: order2.id, index: 1, attendeeName: "Fay Friend" })
  w.twoOrders = { buyer: buyerC }

  // A cancelled seat beside a confirmed one.
  const d = await makeClass("Tartes", 200)
  const buyerD = await makeNamedCustomer(payload, { firstName: "Dana", lastName: "Mixed" })
  const hal = await makeNamedCustomer(payload, { firstName: "Hal", lastName: "Gone" })
  const orderD = await makePaidOrder(payload, buyerD.id, d.course, { quantity: 2, sessionId: d.session.id })
  await makeSeat(payload, { sessionId: d.session.id, customerId: buyerD.id, orderId: orderD.id, index: 0 })
  const guestSeat = await makeSeat(payload, { sessionId: d.session.id, customerId: hal.id, orderId: orderD.id, index: 1, attendeeName: "Hal Gone", status: "cancelled" })
  w.cancelled = { buyer: buyerD, guestSeat }

  // A class that is over, attendance known.
  const e = await makeClass("Brioches", -72)
  const buyerE = await makeNamedCustomer(payload, { firstName: "Eli", lastName: "Past" })
  const orderE = await makePaidOrder(payload, buyerE.id, e.course, { sessionId: e.session.id })
  const seatE = await makeSeat(payload, { sessionId: e.session.id, customerId: buyerE.id, orderId: orderE.id, index: 0 })
  await payload.update({ collection: "enrollments", id: seatE.id, data: { attendance: "present" }, overrideAccess: true })
  w.past = { buyer: buyerE }

  w.empty = await makeNamedCustomer(payload, { locale: "en" })

  // Guests who look alike: a name with no space, two called the same, two with no name.
  const g = await makeClass("Salades", 80)
  const buyerG = await makeNamedCustomer(payload, { firstName: "Gwen", lastName: "Many" })
  const orderG = await makePaidOrder(payload, buyerG.id, g.course, { quantity: 6, sessionId: g.session.id })
  const guestNames = [NO_SPACE_GUEST, "Alex Martin", "Alex Martin", undefined, undefined]
  await makeSeat(payload, { sessionId: g.session.id, customerId: buyerG.id, orderId: orderG.id, index: 0 })
  for (const [i, attendeeName] of guestNames.entries()) {
    const guest = await makeNamedCustomer(payload, { firstName: `Same${i}`, lastName: "Guest" })
    await makeSeat(payload, { sessionId: g.session.id, customerId: guest.id, orderId: orderG.id, index: i + 1, attendeeName })
  }
  w.same = { buyer: buyerG }

  // A real cancellation: a buyer with two guests, 48 h out (the credit tier). The order needs a payment
  // intent id, or the cancel route answers 409.
  // Each language gets its own buyer, class and guests, so the two tests never share a seat.
  w.real = {} as typeof w.real
  for (const [i, loc] of LOCALES.entries()) {
    const f = await makeClass(`Éclairs ${loc}`, 48 + i)
    const buyerF = await makeNamedCustomer(payload, { firstName: "Finn", lastName: "Real" })
    const ana = await makeNamedCustomer(payload, { firstName: "Ana", lastName: "Uno" })
    const bo = await makeNamedCustomer(payload, { firstName: "Bo", lastName: "Dos" })
    const orderF = await makePaidOrder(payload, buyerF.id, f.course, { quantity: 3, sessionId: f.session.id })
    await payload.update({ collection: "orders", id: orderF.id, data: { stripePaymentIntentId: `pi_${uid()}` }, overrideAccess: true })
    const ownF = await makeSeat(payload, { sessionId: f.session.id, customerId: buyerF.id, orderId: orderF.id, index: 0 })
    const anaSeat = await makeSeat(payload, { sessionId: f.session.id, customerId: ana.id, orderId: orderF.id, index: 1, attendeeName: "Ana Uno" })
    const boSeat = await makeSeat(payload, { sessionId: f.session.id, customerId: bo.id, orderId: orderF.id, index: 2, attendeeName: "Bo Dos" })
    w.real[loc] = { buyer: buyerF, ana: anaSeat, bo: boSeat, own: ownF }
  }

  // Same names, really cancelled: the numbers must stay with their seats.
  w.dup = {} as typeof w.dup
  for (const [i, loc] of LOCALES.entries()) {
    const h = await makeClass(`Gnocchis ${loc}`, 60 + i)
    const buyerH = await makeNamedCustomer(payload, { firstName: "Hugo", lastName: "Dup" })
    const orderH = await makePaidOrder(payload, buyerH.id, h.course, { quantity: 5, sessionId: h.session.id })
    await payload.update({ collection: "orders", id: orderH.id, data: { stripePaymentIntentId: `pi_${uid()}` }, overrideAccess: true })
    await makeSeat(payload, { sessionId: h.session.id, customerId: buyerH.id, orderId: orderH.id, index: 0 })
    const seats: { id: number }[] = []
    for (const [n, attendeeName] of ["Alex Martin", "Alex Martin", undefined, undefined].entries()) {
      const guest = await makeNamedCustomer(payload, { firstName: `Dup${n}`, lastName: "Guest" })
      seats.push(await makeSeat(payload, { sessionId: h.session.id, customerId: guest.id, orderId: orderH.id, index: n + 1, attendeeName }))
    }
    w.dup[loc] = { buyer: buyerH, alex: [seats[0]!, seats[1]!], none: [seats[2]!, seats[3]!] }
  }
})

async function signIn(page: Page, customerId: number, locale: Loc, next?: string) {
  const token = await mintLoginToken(payload, customerId, next)
  await page.goto(`${P.verify[locale]}?token=${token}`)
  await page.locator("[data-verify-submit]").click()
  await page.waitForURL((u) => !u.pathname.includes("verifier") && !u.pathname.includes("verify"))
}

async function noSidewaysScroll(page: Page, label = "") {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `sideways scroll ${label}`).toBeLessThanOrEqual(0)
}

async function axe(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()
  const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
  expect(bad.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
}

const rows = (page: Page) => page.locator("[data-class-row]")

for (const locale of LOCALES) {
  const t = T[locale]

  test.describe(`classes ${locale}`, () => {
    test("sign in lands on the first class, fully visible on a phone", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await signIn(page, w.one.buyer.id, locale, P.account[locale])
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title)
      await expect(rows(page)).toHaveCount(1)
      const row = rows(page).first()
      await expect(row.getByRole("heading", { level: 2 })).toHaveText(LONG_CLASS)
      await expect(row.locator("[data-class-when]")).toContainText(/\d.*–.*\d/)
      await expect(row.locator("[data-class-place]")).toContainText("123 rue de l'Exemple")
      await expect(row.locator("[data-class-place] a")).toHaveAttribute("href", "https://maps.example.com/studio")
      // No greeting, no intro, no order number.
      await expect(page.locator("main")).not.toContainText(/CFF-P|Bonjour|Hello/)
      // Date, time, name, place, the person's line and the cancel action: all above the fold.
      const last = await row.locator("[data-cancel-trigger]").boundingBox()
      expect(last && last.y + last.height).toBeLessThanOrEqual(844)
      await noSidewaysScroll(page)
      await axe(page)
    })

    test("a buyer with two guests: one row, one line each, own cancel action", async ({ page }) => {
      await signIn(page, w.three.buyer.id, locale, P.account[locale])
      await expect(rows(page)).toHaveCount(1)
      const lines = rows(page).first().locator("[data-seat-row]")
      await expect(lines).toHaveCount(3)
      await expect(lines.first()).toContainText(t.you)
      // Guests follow by name.
      await expect(lines.nth(1)).toContainText(LONG_GUEST)
      await expect(lines.nth(2)).toContainText("Gia Guest")
      await expect(rows(page).first().locator("[data-cancel-trigger]")).toHaveCount(3)
      // Online courses sit under the classes, with their progress.
      await expect(page.locator("#courses [data-owned-course]")).toHaveCount(1)
      await expect(page.locator("#courses")).toContainText(w.three.online.title)
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await noSidewaysScroll(page, `${width}`)
      }
      await axe(page)
    })

    test("a guest sees their own seat and who to contact", async ({ page }) => {
      await signIn(page, w.three.guest.id, locale, P.account[locale])
      await expect(rows(page)).toHaveCount(1)
      const line = rows(page).first().locator("[data-seat-row]")
      await expect(line).toHaveCount(1)
      await expect(line).toContainText(t.you)
      await expect(line.locator("[data-cancel-trigger]")).toHaveCount(0)
      await expect(line.locator('[data-cancel-blocked="NOT_BUYER"]')).toContainText("Bea")
      await expect(line).not.toContainText("Buyer")
      await expect(page.locator("#courses")).toHaveCount(0)
      await axe(page)
    })

    test("two orders for one class share one row", async ({ page }) => {
      await signIn(page, w.twoOrders.buyer.id, locale, P.account[locale])
      await expect(rows(page)).toHaveCount(1)
      await expect(rows(page).first().locator("[data-seat-row]")).toHaveCount(2)
      await expect(rows(page).first().locator("[data-cancel-trigger]")).toHaveCount(2)
    })

    test("a cancelled seat says so in words, and has no cancel action", async ({ page }) => {
      await signIn(page, w.cancelled.buyer.id, locale, P.account[locale])
      const gone = page.locator(`[data-seat-row][data-enrollment-id="${w.cancelled.guestSeat.id}"]`)
      await expect(gone).toHaveAttribute("data-status", "cancelled")
      await expect(gone).toContainText(t.cancelled)
      await expect(gone.locator("[data-cancel-trigger]")).toHaveCount(0)
      await expect(rows(page).first().locator("[data-cancel-trigger]")).toHaveCount(1)
      await axe(page)
    })

    test("an empty account: one sentence, one button, nothing else", async ({ page }) => {
      await signIn(page, w.empty.id, locale, P.account[locale])
      await expect(rows(page)).toHaveCount(0)
      const empty = page.locator("[data-empty-state]")
      await expect(empty.locator("p")).toHaveCount(1)
      await expect(empty.getByRole("link")).toHaveAttribute("href", locale === "fr" ? "/fr/cours" : "/en/courses")
      await expect(page.locator("#courses")).toHaveCount(0)
      await expect(page.locator("[data-empty-state] svg")).toHaveCount(0)
      await axe(page)
    })

    test("past classes: one row each, attendance in words", async ({ page }) => {
      await signIn(page, w.past.buyer.id, locale, P.history[locale])
      await expect(rows(page)).toHaveCount(1)
      await expect(rows(page).first()).toContainText(t.present)
      await expect(page.locator("#certificates")).toHaveCount(0)
      await axe(page)
    })

    test("/account/sessions redirects to the account", async ({ page }) => {
      await signIn(page, w.one.buyer.id, locale, P.account[locale])
      await page.goto(P.sessions[locale])
      await expect(page).toHaveURL(new RegExp(`${P.account[locale]}$`))
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title)
    })

    test("the menu works by keyboard at 390px, with 44px targets and no sideways scroll", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await signIn(page, w.three.buyer.id, locale, P.account[locale])
      const nav = page.getByRole("navigation", { name: t.menu })
      const labels = locale === "fr"
        ? ["Mes cours", "En ligne", "Cours passés", "Reçus", "Profil"]
        : ["My classes", "Online", "Past classes", "Receipts", "Profile"]
      await expect(nav.getByRole("listitem")).toHaveCount(labels.length + 1)
      await expect(nav.getByRole("link", { name: labels[0]! })).toHaveAttribute("aria-current", "page")
      await nav.getByRole("link", { name: labels[0]! }).focus()
      for (const label of [...labels.slice(1), t.out]) {
        await page.keyboard.press("Tab")
        await expect(nav.getByRole(label === t.out ? "button" : "link", { name: label })).toBeFocused()
      }
      for (const item of await nav.locator("a, button").all()) {
        const b = await item.boundingBox()
        expect(b && b.height).toBeGreaterThanOrEqual(44)
        expect(b && b.x + b.width).toBeLessThanOrEqual(390)
      }
      await noSidewaysScroll(page)
      await nav.getByRole("link", { name: labels[3]! }).focus()
      await page.keyboard.press("Enter")
      await expect(page).toHaveURL(/recus|receipts/)
      await expect(page.getByRole("navigation", { name: t.menu }).getByRole("link", { name: labels[3]! })).toHaveAttribute("aria-current", "page")
    })

    test("online is listed only for someone who owns a course", async ({ page }) => {
      await signIn(page, w.one.buyer.id, locale, P.account[locale])
      await expect(page.getByRole("navigation", { name: t.menu }).getByRole("link", { name: t.online })).toHaveCount(0)
    })

    test("cancel dialog: safe choice first, focus returns to the line, page updates", async ({ page }) => {
      await signIn(page, w.one.buyer.id, locale, P.account[locale])
      const line = page.locator(`[data-seat-row][data-enrollment-id="${w.one.seat.id}"]`)
      await line.locator("[data-cancel-trigger]").click()
      const dialog = page.locator("[data-cancel-dialog]")
      await expect(dialog).toBeVisible()
      // The safe choice is first AND holds the focus when the dialog opens.
      await expect(dialog.getByRole("button").first()).toContainText(locale === "fr" ? "Garder ma place" : "Keep my seat")
      await expect(dialog.getByRole("button", { name: locale === "fr" ? "Garder ma place" : "Keep my seat" })).toBeFocused()
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await noSidewaysScroll(page, `dialog ${width}`)
      }
      await axe(page)
      await page.keyboard.press("Escape")
      await expect(line.locator("[data-cancel-trigger]")).toBeFocused()
    })

    test("the cancel dialog says whose seat it is: two guests are told apart", async ({ page }) => {
      await signIn(page, w.three.buyer.id, locale, P.account[locale])
      const triggers = rows(page).first().locator("[data-cancel-trigger]")
      const labels = await triggers.evaluateAll((els) => els.map((el) => el.textContent ?? ""))
      expect(new Set(labels).size).toBe(3)
      expect(labels[0]).toContain(locale === "fr" ? "votre place" : "your seat")
      expect(labels[1]).toContain(LONG_GUEST)
      expect(labels[2]).toContain("Gia Guest")
      // What a screen reader says: each button has its own name, with the person in it.
      await expect(triggers.nth(0)).toHaveAccessibleName(locale === "fr" ? /votre place/ : /your seat/)
      await expect(triggers.nth(1)).toHaveAccessibleName(new RegExp(LONG_GUEST))
      await expect(triggers.nth(2)).toHaveAccessibleName(/Gia Guest/)
      // A guest's dialog names them, and its safe button is not "my seat".
      await triggers.nth(2).click()
      const dialog = page.locator("[data-cancel-dialog]")
      await expect(dialog.getByRole("heading")).toContainText("Gia Guest")
      await expect(dialog.getByRole("button", { name: locale === "fr" ? "Garder la place" : "Keep the seat" })).toBeFocused()
      await page.keyboard.press("Escape")
      // The buyer's own dialog says so.
      await triggers.first().click()
      await expect(dialog.getByRole("heading")).toHaveText(locale === "fr" ? "Annuler votre place ?" : "Cancel your seat?")
      await expect(dialog.getByRole("button", { name: locale === "fr" ? "Garder ma place" : "Keep my seat" })).toBeFocused()
    })

    test("a 60-character guest name with no space wraps inside the dialog and keeps the buttons reachable", async ({ page }) => {
      await signIn(page, w.same.buyer.id, locale, P.account[locale])
      const trigger = rows(page).first().locator("[data-cancel-trigger]").filter({ has: page.locator(`text=${NO_SPACE_GUEST}`) })
      await trigger.click()
      const dialog = page.locator("[data-cancel-dialog]")
      await expect(dialog.getByRole("heading")).toContainText(NO_SPACE_GUEST)
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        const fits = await dialog.evaluate((el) => ({ content: el.scrollWidth, box: el.clientWidth }))
        expect(fits.content, `dialog content wider than the dialog at ${width}`).toBeLessThanOrEqual(fits.box)
        const box = (await dialog.boundingBox())!
        const confirm = (await dialog.locator("[data-cancel-confirm]").boundingBox())!
        expect(confirm.x, `confirm button cut off at ${width}`).toBeGreaterThanOrEqual(box.x)
        expect(confirm.x + confirm.width, `confirm button cut off at ${width}`).toBeLessThanOrEqual(box.x + box.width + 1)
        await noSidewaysScroll(page, `dialog ${width}`)
      }
    })

    test("guests with the same name, or none, are told apart by a number and never by an email", async ({ page }) => {
      await signIn(page, w.same.buyer.id, locale, P.account[locale])
      const row = rows(page).first()
      const names = await row.locator(".acc-seat-who").allTextContents()
      const guest = locale === "fr" ? "Invité·e" : "Guest"
      expect(names).toContain("Alex Martin (1)")
      expect(names).toContain("Alex Martin (2)")
      expect(names).toContain(`${guest} (1)`)
      expect(names).toContain(`${guest} (2)`)
      expect(names).toContain(NO_SPACE_GUEST)
      expect(new Set(names).size).toBe(names.length)
      await expect(row).not.toContainText("@")
      // What a screen reader says: each button names its own person, with the number.
      const triggerOf = (who: string) => row.locator("[data-seat-row]", { hasText: who }).locator("[data-cancel-trigger]")
      const esc = (v: string) => v.replace(/[()]/g, "\\$&")
      // A guest without a name is "Invité·e (n)" on the line, but "a guest's seat (n)" in names and titles.
      const unnamed = (n: number) => (locale === "fr" ? `place d'une personne invitée (${n})` : `a guest’s seat (${n})`)
      const unnamedTitle = (n: number) => (locale === "fr" ? `Annuler la place d'une personne invitée (${n}) ?` : `Cancel the seat of a guest (${n})?`)
      await expect(triggerOf("Alex Martin (1)")).toHaveAccessibleName(new RegExp(esc("Alex Martin (1)")))
      await expect(triggerOf("Alex Martin (2)")).toHaveAccessibleName(new RegExp(esc("Alex Martin (2)")))
      await expect(triggerOf(`${guest} (1)`)).toHaveAccessibleName(new RegExp(esc(unnamed(1))))
      await expect(triggerOf(`${guest} (2)`)).toHaveAccessibleName(new RegExp(esc(unnamed(2))))
      // Every cancel button on the page has a different name.
      const allTriggers = page.locator("[data-cancel-trigger]")
      const accessibleNames: string[] = []
      for (let i = 0; i < (await allTriggers.count()); i++) {
        accessibleNames.push(await allTriggers.nth(i).evaluate((el) => el.getAttribute("aria-label") ?? el.textContent ?? ""))
      }
      expect(accessibleNames.length).toBeGreaterThanOrEqual(5)
      expect(new Set(accessibleNames).size).toBe(accessibleNames.length)
      await row.locator("[data-seat-row]", { hasText: "Alex Martin (2)" }).locator("[data-cancel-trigger]").click()
      const dialog = page.locator("[data-cancel-dialog]")
      await expect(dialog.getByRole("heading")).toContainText(locale === "fr" ? "Annuler la place de Alex Martin (2)" : "Cancel Alex Martin (2)")
      await expect(dialog).not.toContainText("@")
      await page.keyboard.press("Escape")
      await row.locator("[data-seat-row]", { hasText: `${guest} (2)` }).locator("[data-cancel-trigger]").click()
      await expect(dialog.getByRole("heading")).toHaveText(unnamedTitle(2))
      await expect(dialog).not.toContainText("@")
    })

    test("the French question mark never sits alone: no-break space before it", async ({ page }) => {
      test.skip(locale !== "fr", "French typography")
      await page.setViewportSize({ width: 390, height: 844 })
      await signIn(page, w.three.buyer.id, locale, P.account[locale])
      await rows(page).first().locator("[data-seat-row]", { hasText: "Gia Guest" }).locator("[data-cancel-trigger]").click()
      const title = page.locator("[data-cancel-dialog]").getByRole("heading")
      expect(await title.evaluate((el) => el.textContent)).toBe("Annuler la place de Gia Guest ?")
      // The question mark shares its line with the name: the title's last line holds more than the mark.
      const lastLine = await title.evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const rects = [...range.getClientRects()].filter((r) => r.width > 0)
        const bottom = Math.max(...rects.map((r) => r.bottom))
        return rects.filter((r) => r.bottom >= bottom - 1).reduce((sum, r) => sum + r.width, 0)
      })
      expect(lastLine).toBeGreaterThan(40)
    })

    test("cancelling guest (1) of two with the same name, or none: the numbers stay with their seats", async ({ page }) => {
      const wd = w.dup[locale]
      await signIn(page, wd.buyer.id, locale, P.account[locale])
      const guest = locale === "fr" ? "Invité·e" : "Guest"
      const line = (id: number) => page.locator(`[data-seat-row][data-enrollment-id="${id}"]`)
      const who = (id: number) => line(id).locator(".acc-seat-who")
      // Before: numbered in booking order.
      await expect(who(wd.alex[0].id)).toContainText("Alex Martin (1)")
      await expect(who(wd.alex[1].id)).toContainText("Alex Martin (2)")
      await expect(who(wd.none[0].id)).toContainText(`${guest} (1)`)
      await expect(who(wd.none[1].id)).toContainText(`${guest} (2)`)
      for (const [first, second, label] of [
        [wd.alex[0], wd.alex[1], "Alex Martin"],
        [wd.none[0], wd.none[1], guest],
      ] as const) {
        // The line says "Invité·e (n)"; button and dialog say "a guest's seat (n)".
        const spoken = (n: number) => (label === guest ? (locale === "fr" ? `place d'une personne invitée (${n})` : `a guest’s seat (${n})`) : `${label} (${n})`)
        await line(first.id).locator("[data-cancel-trigger]").click()
        const dialog = page.locator("[data-cancel-dialog]")
        // The title has its own wording: for a guest without a name, the sentence about "a guest's seat".
        const title = dialog.getByRole("heading")
        if (label === guest) {
          await expect(title).toHaveText(locale === "fr" ? "Annuler la place d'une personne invitée (1) ?" : "Cancel the seat of a guest (1)?")
        } else {
          await expect(title).toContainText("Alex Martin (1)")
        }
        const response = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/api/enrollments/${first.id}/cancel`))
        await dialog.locator("[data-cancel-confirm]").click()
        expect((await response).status()).toBe(200)
        await dialog.locator(".acc-btn.quiet").click()
        await expect(dialog).toBeHidden()
        // After: the cancelled seat is still (1), the other still (2).
        await expect(line(first.id)).toHaveAttribute("data-status", "cancelled")
        await expect(who(first.id)).toContainText(`${label} (1)`)
        await expect(who(first.id)).toContainText(t.cancelled)
        await expect(who(second.id)).toContainText(`${label} (2)`)
        await expect(who(second.id)).not.toContainText(t.cancelled)
        await expect(line(second.id).locator("[data-cancel-trigger]")).toHaveAccessibleName(new RegExp(spoken(2).replace(/[()]/g, "\\$&")))
      }
    })

    test("cancelling one of two guests: only that line changes, and focus lands on it", async ({ page }) => {
      const wr = w.real[locale]
      await signIn(page, wr.buyer.id, locale, P.account[locale])
      const line = (id: number) => page.locator(`[data-seat-row][data-enrollment-id="${id}"]`)
      await line(wr.ana.id).locator("[data-cancel-trigger]").click()
      const dialog = page.locator("[data-cancel-dialog]")
      await expect(dialog.getByRole("heading")).toContainText("Ana Uno")
      const response = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/api/enrollments/${wr.ana.id}/cancel`))
      await dialog.locator("[data-cancel-confirm]").click()
      expect((await response).status()).toBe(200)
      // The credit code is shown until the dialog is closed.
      await expect(dialog.locator("code")).toBeVisible()
      await dialog.locator(".acc-btn.quiet").click()
      await expect(dialog).toBeHidden()
      await expect(line(wr.ana.id)).toHaveAttribute("data-status", "cancelled")
      await expect(line(wr.ana.id)).toContainText(t.cancelled)
      await expect(line(wr.ana.id).locator("[data-cancel-trigger]")).toHaveCount(0)
      await expect(line(wr.ana.id)).toBeFocused()
      for (const id of [wr.bo.id, wr.own.id]) {
        await expect(line(id)).toHaveAttribute("data-status", "confirmed")
        await expect(line(id)).not.toContainText(t.cancelled)
        await expect(line(id).locator("[data-cancel-trigger]")).toHaveCount(1)
      }
    })
  })
}

test.describe("real redirects", () => {
  for (const locale of LOCALES) {
    test(`signed out, the account and receipts answer with a redirect to sign in (${locale})`, async ({ request, baseURL }) => {
      const login = locale === "fr" ? "/fr/connexion" : "/en/auth/login"
      const receipts = locale === "fr" ? "/fr/compte/recus" : "/en/account/receipts"
      const origin = new URL(baseURL!).origin
      for (const url of [P.account[locale], receipts]) {
        const res = await request.get(url, { maxRedirects: 0 })
        expect(res.status(), url).toBeGreaterThanOrEqual(300)
        expect(res.status(), url).toBeLessThan(400)
        const to = new URL(res.headers().location!, origin)
        expect(to.origin, url).toBe(origin)
        expect(to.pathname, url).toBe(login)
      }
      // /account/sessions goes to /account first, which then goes to sign in.
      const first = await request.get(P.sessions[locale], { maxRedirects: 0 })
      expect(first.status()).toBeGreaterThanOrEqual(300)
      expect(first.status()).toBeLessThan(400)
      const firstTo = new URL(first.headers().location!, origin)
      expect(firstTo.origin).toBe(origin)
      expect(firstTo.pathname).toBe(P.account[locale])
      const followed = await request.get(P.sessions[locale])
      expect(new URL(followed.url()).origin).toBe(origin)
      expect(new URL(followed.url()).pathname).toBe(login)
    })

    test(`signed in, /account/sessions answers with a redirect to the account (${locale})`, async ({ page, baseURL }) => {
      await signIn(page, w.one.buyer.id, locale, P.account[locale])
      const res = await page.request.get(P.sessions[locale], { maxRedirects: 0 })
      expect(res.status()).toBeGreaterThanOrEqual(300)
      expect(res.status()).toBeLessThan(400)
      const to = new URL(res.headers().location!, baseURL!)
      expect(to.origin).toBe(new URL(baseURL!).origin)
      expect(to.pathname).toBe(P.account[locale])
    })
  }
})

test.describe("sign in", () => {
  for (const locale of LOCALES) {
    test(`login states ${locale}: wrong email, too many requests, server error, sent with the address`, async ({ page }) => {
      await page.goto(P.login[locale])
      const email = page.getByLabel(locale === "fr" ? "Courriel" : "Email")
      const submit = page.locator("button[type=submit]")
      await email.fill("not-an-email")
      await submit.click()
      await expect(email).toHaveAttribute("aria-invalid", "true")
      await expect(page.locator("#login-email-error")).toBeVisible()
      for (const status of [429, 500]) {
        await page.route("**/api/auth/magic-link/request", (r) => r.fulfill({ status, contentType: "application/json", body: "{}" }))
        await email.fill("a@example.com")
        await submit.click()
        // The form's own alert (Next's route announcer is a role=alert too).
        await expect(page.locator("form [role=alert]")).toBeVisible()
        await page.unroute("**/api/auth/magic-link/request")
      }
      await page.route("**/api/auth/magic-link/request", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }))
      await email.fill(LONG_EMAIL)
      await submit.click()
      await expect(page.locator("[data-login-address]")).toHaveText(LONG_EMAIL)
      // The state's own title is the only h1, it holds the focus, and the first intro is gone.
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "fr" ? "Vérifiez votre boîte de réception" : "Check your inbox")
      await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
      await expect(page.locator("main")).not.toContainText(locale === "fr" ? "Entrez votre courriel" : "Enter your email")
      await noSidewaysScroll(page)
      await page.getByRole("button", { name: locale === "fr" ? "Utiliser une autre adresse" : "Use a different address" }).click()
      await expect(email).toBeFocused()
      await expect(email).toHaveValue("")
    })

    test(`verify ${locale}: an expired link has one h1 and the focus is on it`, async ({ page }) => {
      await page.route("**/api/auth/magic-link/verify", (r) => r.fulfill({ status: 400, contentType: "application/json", body: "{}" }))
      await page.goto(`${P.verify[locale]}?token=expired-token`)
      await page.locator("[data-verify-submit]").click()
      await expect(page.locator("[data-verify-invalid]")).toHaveAttribute("data-reason", "invalid")
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "fr" ? "Lien invalide ou expiré" : "Link invalid or expired")
      await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
      await expect(page.locator("main")).not.toContainText(locale === "fr" ? "Un clic" : "One click")
    })

    test(`verify ${locale}: the title is no heavier than 500, a link without a token is its own state`, async ({ page }) => {
      await page.goto(P.verify[locale])
      await expect(page.locator("[data-verify-invalid]")).toHaveAttribute("data-reason", "missing")
      const weight = await page.getByRole("heading", { level: 1 }).evaluate((el) => Number(getComputedStyle(el).fontWeight))
      expect(weight).toBeLessThanOrEqual(500)
      // The state's own title is the only h1; the "one click" intro is gone.
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "fr" ? "Lien incomplet" : "Incomplete link")
      await expect(page.locator("main")).not.toContainText(locale === "fr" ? "Un clic" : "One click")
      await axe(page)
    })
  }
})

test("account pages share the header's left edge at 1440 and 1920", async ({ page }) => {
  await signIn(page, w.one.buyer.id, "fr", P.account.fr)
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    const title = await page.getByRole("heading", { level: 1 }).boundingBox()
    const head = await page.locator("header a").first().boundingBox()
    expect(Math.abs((title?.x ?? -1) - (head?.x ?? -2)), `${width}`).toBeLessThanOrEqual(2)
  }
})

// Pictures for review. Each shot is its own state; they run last so a failed check above is reported first.
for (const locale of LOCALES) {
  test(`pictures ${locale}`, async ({ page }) => {
    test.setTimeout(300_000)
    const snap = async (name: string, ready?: () => Promise<void>) => {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        if (ready) await ready()
        await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" })
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({ path: `test-results/w6-07a/${locale}-${name}-${width}.png`, fullPage: true })
      }
    }
    // Signed out: sign in, link sent, expired link.
    await page.goto(P.login[locale])
    await snap("sign-in")
    await page.route("**/api/auth/magic-link/request", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }))
    await page.getByLabel(locale === "fr" ? "Courriel" : "Email").fill("friend@example.com")
    await page.locator("button[type=submit]").click()
    await expect(page.locator("[data-login-sent]")).toBeVisible()
    await snap("link-sent")
    await page.route("**/api/auth/magic-link/verify", (r) => r.fulfill({ status: 400, contentType: "application/json", body: "{}" }))
    await page.goto(`${P.verify[locale]}?token=expired-token`)
    await page.locator("[data-verify-submit]").click()
    await expect(page.locator("[data-verify-invalid]")).toBeVisible()
    await snap("expired-link")
    await page.unroute("**/api/auth/magic-link/verify")
    await page.unroute("**/api/auth/magic-link/request")
    // Signed in.
    const go = async (customerId: number, url: string) => {
      await page.context().clearCookies()
      await signIn(page, customerId, locale, url)
      await page.waitForLoadState("load")
      // Never take a picture of a half-loaded page.
      await expect(page.locator("[data-class-row], [data-empty-state]").first()).toBeVisible()
    }
    await go(w.one.buyer.id, P.account[locale])
    await snap("home-one-class")
    await go(w.three.buyer.id, P.account[locale])
    await snap("home-three-seats-online")
    await page.locator("[data-cancel-trigger]").first().click()
    await expect(page.locator("[data-cancel-dialog]")).toBeVisible()
    // After the opening animation (overlay and dialog), so the picture shows the settled dialog.
    const settled = () => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))).then(() => undefined))
    await settled()
    await snap("cancel-dialog", settled)
    await go(w.cancelled.buyer.id, P.account[locale])
    await snap("home-cancelled")
    await go(w.empty.id, P.account[locale])
    await snap("home-empty")
    await go(w.past.buyer.id, P.history[locale])
    await snap("past-classes")
  })
}

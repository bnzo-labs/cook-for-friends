import type { PayloadRequest } from "payload"
import { expect, it } from "vitest"
import { formatTime } from "../home/format"
import { search } from "./search-data"

const startsAt = "2027-01-03T02:07:00Z"
const title = { fr: "Pain au levain", en: "Sourdough bread" }
type Locale = "all" | "fr" | "en"
const req = {
  payload: {
    config: { routes: { admin: "/admin" } },
    async find(options: { collection: string; locale: Locale; req: { locale?: Locale } }) {
      const { collection, req } = options
      // Payload sets the request locale before asynchronous work and reads it later.
      req.locale = options.locale
      await Promise.resolve()
      const locale = req.locale
      const docs: Record<string, unknown[]> = {
        customers: [],
        courses: [{ id: 1, title: locale === "all" ? title : title[locale], price: 1200 }],
        sessions: [{ id: 2, course: 1, startsAt, status: "scheduled" }],
        orders: [{ id: 3, number: "CFF-123", total: 1200, status: "paid", items: [{ course: 1 }] }],
      }
      return { docs: docs[collection] }
    },
  },
} as unknown as PayloadRequest

for (const lang of ["es", "en"] as const) {
  it(`matches both course titles and displays the preferred title in ${lang}`, async () => {
    const preferred = lang === "en" ? title.en : title.fr
    for (const query of Object.values(title)) {
      const groups = await search(req, query, lang)
      expect(groups.map((g) => g.kind)).toEqual(["classes", "orders", "courses"])
      const [session, order, course] = groups.map((g) => g.rows[0])
      expect(session?.title).toBe(preferred)
      expect(course?.title).toBe(preferred)
      expect(order?.detail).toContain(preferred)
    }
  })

  it(`uses the Classes list time in ${lang}`, async () => {
    const groups = await search(req, "2027", lang)
    expect(groups[0]?.rows[0]?.detail).toContain(formatTime(startsAt, lang))
  })
}

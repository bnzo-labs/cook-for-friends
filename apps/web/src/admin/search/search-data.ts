import type { PayloadRequest } from "payload"
import { strings, type Lang } from "../frame/strings"
import { contentLocale, fallbackLocaleOf } from "../home/calendar-data"
import { formatTime, longDateWithYear } from "../home/format"
import { dayKeyOf } from "../home/week"
import { isUpcoming } from "../lists/class-rules"
import { listHref } from "../lists/list-params"
import { boughtOf, statusWordOf } from "../lists/order-rules"
import { fullName } from "../lists/orders-data"
import { money, recordWords } from "../lists/record-words"
import { classFilter, rank, type Candidate } from "./search-rules"

export async function search(req: PayloadRequest, query: string, lang: Lang) {
  const locale = contentLocale(lang)
  const read = { req, overrideAccess: false, pagination: false, depth: 0, locale, fallbackLocale: fallbackLocaleOf(locale) } as const
  const { payload } = req
  const [customers, courses, sessions, orders] = await Promise.all([
    payload.find({ ...read, collection: "customers", select: { firstName: true, lastName: true, email: true, phone: true } }),
    // Payload mutates req.locale, so the all-locales read needs its own request.
    payload.find({
      ...read,
      req: { user: req.user },
      collection: "courses",
      locale: "all",
      fallbackLocale: false,
      select: { title: true, price: true },
    }),
    payload.find({ ...read, collection: "sessions", select: { course: true, startsAt: true, status: true } }),
    payload.find({
      ...read,
      collection: "orders",
      sort: "-createdAt",
      select: {
        number: true,
        customer: true,
        email: true,
        total: true,
        status: true,
        items: { course: true, description: true },
      },
    }),
  ])
  const base = (payload.config.routes.admin || "/admin") + "/collections/"
  const people = new Map(customers.docs.map((c) => [c.id, c]))
  const localized = courses.docs.map((course) => {
    // Payload types localized fields as strings even when reading all locales.
    const names = (course.title ?? {}) as unknown as Partial<Record<"fr" | "en", string | null>>
    const alternate = names[fallbackLocaleOf(locale)] ?? ""
    return { ...course, title: names[locale] || alternate, alternate }
  })
  const titles = new Map(localized.map((c) => [c.id, c]))
  const courseOf = (ref: number | { id: number }) => titles.get(typeof ref === "number" ? ref : ref.id)
  const rows: Candidate[] = []
  for (const c of customers.docs) {
    rows.push({
      kind: "customers",
      id: c.id,
      title: fullName(c) || c.email,
      detail: fullName(c) ? c.email : (c.phone ?? ""),
      phone: c.phone ?? "",
      address: listHref(base + "customers", { filter: "all", page: 1, openId: c.id }, "all", "customer"),
    })
  }
  for (const c of localized) {
    rows.push({ kind: "courses", id: c.id, title: c.title, extra: c.alternate, detail: money(c.price), address: base + "courses/" + c.id })
  }
  const now = new Date()
  const t = strings(lang)
  for (const s of sessions.docs) {
    const filter = classFilter(s.startsAt, s.status, now)
    const course = courseOf(s.course)
    const day = dayKeyOf(s.startsAt)
    const detail = [longDateWithYear(day, lang, now), formatTime(s.startsAt, lang)]
    if (filter === "cancelled") detail.push(t.cancelled)
    rows.push({
      kind: "classes",
      id: s.id,
      title: course?.title || t.classes,
      detail: detail.join(", "),
      extra: [t.classes, day.slice(0, 4), course?.alternate].join(" "),
      startsAt: s.startsAt,
      past: filter === "past" || (filter === "cancelled" && !isUpcoming(s.startsAt, now)),
      address: listHref(base + "sessions", { filter, page: 1, openId: s.id }, "upcoming"),
    })
  }
  for (const o of orders.docs) {
    const c = o.customer ? people.get(typeof o.customer === "number" ? o.customer : o.customer.id) : undefined
    const items = o.items?.map((item) => ({ description: item.description, course: courseOf(item.course) }))
    rows.push({
      kind: "orders",
      id: o.id,
      title: [o.number, fullName(c) || o.email].join(", "),
      detail: [boughtOf(items), money(o.total), recordWords(lang).orderStatus[statusWordOf(o.status)]].join(", "),
      extra: [
        t.orders,
        boughtOf(items),
        o.email,
        c?.email,
        o.number.replace(/^CFF-/i, ""),
        ...(items?.flatMap((i) => [i.description, i.course?.alternate]) ?? []),
      ].join(" "),
      address: listHref(base + "orders", { filter: "all", page: 1, openId: o.id }, "all", "order"),
    })
  }
  return rank(query, rows)
}

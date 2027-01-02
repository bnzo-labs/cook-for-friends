"use server"

import { headers } from "next/headers"
import { ValidationError } from "payload"
import { getPayload } from "@/lib/payload"
import { isStaff } from "@/modules/identity"
import { langOf, type Lang } from "../frame/strings"
import { contentLocale, courseTitleOf, fallbackLocaleOf } from "../home/calendar-data"
import { formatTime } from "../home/format"
import { addDays, startOfDay } from "../home/week"
import { blank, localTime, validDay, validate, type Draft, type Errors } from "./rules"
import { labels } from "./strings"

async function access(lang: Lang) {
  const payload = await getPayload()
  const { user } = await payload.auth({ headers: await headers() })
  if (user?.collection !== "users" || !isStaff(user)) throw new Error("Forbidden")
  const locale = contentLocale(langOf(lang))
  return { payload, options: { user, overrideAccess: false, locale, fallbackLocale: fallbackLocaleOf(locale) } }
}

export async function previous(course: number, lang: Lang) {
  if (!Number.isSafeInteger(course) || course < 1) throw new Error("Invalid course")
  const { payload, options } = await access(lang)
  const { docs: [last] } = await payload.find({
    ...options, collection: "sessions", depth: 0, limit: 1, sort: "-startsAt",
    where: { course: { equals: course } },
    select: { startsAt: true, endsAt: true, capacity: true, location: true },
  })
  const place = last?.location
  return {
    start: last ? localTime(last.startsAt) : "", end: last ? localTime(last.endsAt) : "",
    capacity: last ? String(last.capacity) : "", name: place?.name ?? "", address: place?.address ?? "",
    city: place?.city ?? "", postalCode: place?.postalCode ?? "", mapsUrl: place?.mapsUrl ?? "",
  }
}

export async function sameDay(day: string, lang: Lang) {
  if (typeof day !== "string" || !validDay(day)) throw new Error("Invalid date")
  const { payload, options } = await access(lang)
  const { docs } = await payload.find({
    ...options, collection: "sessions", pagination: false, depth: 1, sort: "startsAt",
    where: {
      status: { not_equals: "cancelled" },
      startsAt: { greater_than_equal: startOfDay(day).toISOString(), less_than: startOfDay(addDays(day, 1)).toISOString() },
    },
    select: { startsAt: true, course: true }, populate: { courses: { title: true } },
  })
  return docs.map(s => courseTitleOf(s.course) + " " + labels[langOf(lang)].at + " " + formatTime(s.startsAt, langOf(lang)))
}

export async function saveClass(input: Draft, language: Lang): Promise<{ id: number } | { errors: Errors }> {
  const lang = langOf(language)
  const { payload, options } = await access(lang)
  const d = { ...blank }
  for (const key of Object.keys(d) as (keyof Draft)[]) {
    if (typeof input?.[key] !== "string") throw new Error("Invalid field")
    d[key] = input[key].trim()
  }
  const { errors, start, end } = validate(d, lang)
  if (Object.keys(errors).length || !start || !end) return { errors }
  const { course, capacity, name, address, city, postalCode, mapsUrl, level, notes } = d
  const location = { name, address, city, postalCode, mapsUrl }
  try {
    const session = await payload.create({
      ...options, collection: "sessions", depth: 0,
      data: { course: Number(course), capacity: Number(capacity), startsAt: start, endsAt: end, status: "scheduled", location,
        ...(level ? { level: level as "beginner" | "intermediate" | "advanced" } : {}), ...(notes ? { notes } : {}) },
    })
    return { id: session.id }
  } catch (error) {
    if (error instanceof ValidationError && error.data.errors.some(e => e.path === "course")) {
      return { errors: { course: labels[lang].choose } }
    }
    throw error
  }
}

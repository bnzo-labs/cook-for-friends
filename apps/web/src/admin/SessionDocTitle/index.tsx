import type { UIFieldServerProps } from "payload"

import { SetDocumentTitle } from "../forms/SetDocumentTitle"
import { contentLocale, fallbackLocaleOf } from "../home/calendar-data"
import { formatTime, longDate } from "../home/format"
import { dayKeyOf } from "../home/week"

type Title = string | Record<string, unknown> | null | undefined

/** A course title that is plain text or a per-language object, in the admin language first. */
function titleText(value: Title, lang: "es" | "en"): string | null {
  if (typeof value === "string") return value || null
  if (value && typeof value === "object") {
    const pick = lang === "en" ? [value["en"], value["fr"]] : [value["fr"], value["en"]]
    return (pick.find((v) => typeof v === "string" && v) as string | undefined) ?? null
  }
  return null
}

/**
 * The one title of the class edit screen: the course and the date in words, for example
 * "Macarons, Tuesday, Dec 29, 2:00 PM". It is handed to the page's own title (the `h1` in the
 * header, which Payload fills with the raw date). Presentational: no database column.
 */
export async function SessionDocTitle({ data, i18n, payload }: UIFieldServerProps) {
  const lang: "es" | "en" = i18n?.language === "en" ? "en" : "es"
  const doc = data as Record<string, unknown> | null | undefined
  const startsAt = doc?.startsAt as string | undefined
  const courseRaw = doc?.course

  let courseTitle: string | null = null
  if (courseRaw && typeof courseRaw === "object") {
    courseTitle = titleText((courseRaw as Record<string, unknown>)["title"] as Title, lang)
  } else if (typeof courseRaw === "string" || typeof courseRaw === "number") {
    try {
      const locale = contentLocale(lang)
      const course = (await payload.findByID({
        collection: "courses",
        id: courseRaw,
        depth: 0,
        locale,
        fallbackLocale: fallbackLocaleOf(locale),
        overrideAccess: true,
      })) as unknown as Record<string, unknown>
      courseTitle = titleText(course?.["title"] as Title, lang)
    } catch {
      /* Not critical: the title falls back to the date alone. */
    }
  }

  const when = startsAt ? `${longDate(dayKeyOf(startsAt), lang)}, ${formatTime(startsAt, lang)}` : ""
  const title = [courseTitle, when].filter(Boolean).join(", ")
  // A new class has no course or date yet: Payload's own "Create new" title stays.
  if (!title) return null
  return <SetDocumentTitle title={title} marker="session" />
}

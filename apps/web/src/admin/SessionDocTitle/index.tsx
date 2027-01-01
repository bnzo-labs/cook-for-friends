import type { UIFieldServerProps } from "payload"

import { contentLocale, fallbackLocaleOf } from "../home/calendar-data"
import { SessionTitle, titleText, type Title } from "./SessionTitle"

/**
 * The one title of the class edit screen: the course and the date in words, for example
 * "Macarons, Tuesday, Dec 29, 2:00 PM". The server reads the course name once; the client part
 * hands the words to the page's own title (the `h1` in the header) and keeps them current after a
 * save. Presentational: no database column.
 */
export async function SessionDocTitle({ data, i18n, payload }: UIFieldServerProps) {
  const lang: "es" | "en" = i18n?.language === "en" ? "en" : "es"
  const doc = data as Record<string, unknown> | null | undefined
  const courseRaw = doc?.course

  let courseTitle: string | null = null
  let courseId: string | number | null = null
  if (courseRaw && typeof courseRaw === "object") {
    courseId = ((courseRaw as Record<string, unknown>)["id"] as string | number | undefined) ?? null
    courseTitle = titleText((courseRaw as Record<string, unknown>)["title"] as Title, lang)
  } else if (typeof courseRaw === "string" || typeof courseRaw === "number") {
    courseId = courseRaw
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
      /* Not critical: the client looks the course up, or the title falls back to the date alone. */
    }
  }

  return <SessionTitle lang={lang} initialCourseId={courseId} initialCourseTitle={courseTitle} />
}

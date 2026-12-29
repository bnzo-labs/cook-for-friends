import { cache } from "react"
import { listPublishedCourses } from "@/modules/catalog"
import type { Locale } from "@/modules/_shared"

/**
 * True while at least one online course is published. Header, footer and home page all ask;
 * `cache` makes it one query per request. A failed read counts as "none": the menu never
 * shows an online link it can't stand behind.
 */
export const hasPublishedOnlineCourse = cache(async (locale: Locale): Promise<boolean> => {
  try {
    return (await listPublishedCourses(locale, { format: "online" })).length > 0
  } catch {
    return false
  }
})

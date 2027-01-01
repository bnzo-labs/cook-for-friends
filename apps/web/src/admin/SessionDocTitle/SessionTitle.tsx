"use client"

import { useConfig, useDocumentInfo } from "@payloadcms/ui"
import { useEffect, useState } from "react"

import { SetDocumentTitle } from "../forms/SetDocumentTitle"
import { formatTime, longDate } from "../home/format"

export type Title = string | Record<string, unknown> | null | undefined

/** A course title that is plain text or a per-language object, in the admin language first. */
export function titleText(value: Title, lang: "es" | "en"): string | null {
  if (typeof value === "string") return value || null
  if (value && typeof value === "object") {
    const pick = lang === "en" ? [value["en"], value["fr"]] : [value["fr"], value["en"]]
    return (pick.find((v) => typeof v === "string" && v) as string | undefined) ?? null
  }
  return null
}

const dayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Toronto" })

/**
 * The class title ("Macarons, Tuesday, Dec 29, 2:00 PM") from the record Payload holds now, so it
 * follows a save. The server only knows the course name it read when the page was opened; another
 * course is looked up by id.
 */
export function SessionTitle({
  lang,
  initialCourseId,
  initialCourseTitle,
}: {
  lang: "es" | "en"
  initialCourseId: string | number | null
  initialCourseTitle: string | null
}) {
  const { id, data } = useDocumentInfo()
  const { config } = useConfig()
  const record = data as Record<string, unknown> | undefined
  const raw = record?.["course"]
  const courseId =
    raw && typeof raw === "object"
      ? ((raw as Record<string, unknown>)["id"] as string | number | undefined)
      : (raw as string | number | undefined)
  const populated = raw && typeof raw === "object" ? titleText((raw as Record<string, unknown>)["title"] as Title, lang) : null
  const startsAt = record?.["startsAt"] as string | undefined

  const [fetched, setFetched] = useState<{ id: string | number; title: string | null } | null>(null)
  const known = populated ?? (courseId != null && String(courseId) === String(initialCourseId) ? initialCourseTitle : null)
  const needsFetch = courseId != null && !known && fetched?.id !== courseId

  useEffect(() => {
    if (!needsFetch || courseId == null) return
    const controller = new AbortController()
    fetch(`${config.routes.api}/courses/${courseId}?depth=0&locale=all`, { credentials: "include", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((course: { title?: Title } | null) => setFetched({ id: courseId, title: titleText(course?.title, lang) }))
      .catch(() => {
        /* The title falls back to the date alone. */
      })
    return () => controller.abort()
  }, [needsFetch, courseId, config.routes.api, lang])

  if (!id) return null
  const courseTitle = known ?? (fetched?.id === courseId ? fetched?.title : null) ?? null
  const when = startsAt ? `${longDate(dayKey.format(new Date(startsAt)), lang)}, ${formatTime(startsAt, lang)}` : ""
  const title = [courseTitle, when].filter(Boolean).join(", ")
  if (!title) return null
  return <SetDocumentTitle title={title} marker="session" />
}

import type { UIFieldServerProps } from "payload"

/**
 * SessionDocTitle — UI field rendered at the top of the session edit form.
 * Shows a human-readable title: "{course title} · {short weekday} {day} {short month}, {time}"
 * Example: "Macarons · mar 9 dic, 14:00"
 *
 * Uses data.startsAt and data.course (populated as object or raw ID).
 * No DB column; purely presentational.
 */
export async function SessionDocTitle({ data, i18n, payload }: UIFieldServerProps) {
  const lang: "es" | "en" = i18n?.language === "en" ? "en" : "es"
  const doc = data as Record<string, unknown> | null | undefined

  const startsAt = doc?.startsAt as string | undefined
  const courseRaw = doc?.course

  /* Resolve course title — may be a populated object or a raw ID */
  let courseTitle = "—"
  if (courseRaw && typeof courseRaw === "object") {
    const c = courseRaw as Record<string, unknown>
    const titleField = c["title"]
    if (titleField && typeof titleField === "object") {
      const t = titleField as Record<string, unknown>
      courseTitle = (lang === "en" ? (t["en"] ?? t["fr"]) : (t["fr"] ?? t["en"])) as string ?? "—"
    } else if (typeof titleField === "string") {
      courseTitle = titleField
    }
  } else if (typeof courseRaw === "string" || typeof courseRaw === "number") {
    /* Raw ID — fetch the title */
    try {
      const course = await payload.findByID({
        collection: "courses",
        id: courseRaw,
        depth: 0,
        overrideAccess: true,
      }) as unknown as Record<string, unknown>
      const titleField = course?.["title"] as Record<string, unknown> | string | undefined
      if (titleField && typeof titleField === "object") {
        const t = titleField as Record<string, unknown>
        courseTitle = (lang === "en" ? (t["en"] ?? t["fr"]) : (t["fr"] ?? t["en"])) as string ?? "—"
      } else if (typeof titleField === "string") {
        courseTitle = titleField
      }
    } catch {
      /* non-critical — fall back to dash */
    }
  }

  /* Format start time */
  let formattedDate = ""
  if (startsAt) {
    try {
      const locale = lang === "en" ? "en-CA" : "es-419"
      const dateObj = new Date(startsAt)
      const weekday = new Intl.DateTimeFormat(locale, {
        timeZone: "America/Toronto",
        weekday: "short",
      }).format(dateObj)
      const day = new Intl.DateTimeFormat(locale, {
        timeZone: "America/Toronto",
        day: "numeric",
      }).format(dateObj)
      const month = new Intl.DateTimeFormat(locale, {
        timeZone: "America/Toronto",
        month: "short",
      }).format(dateObj)
      const time = new Intl.DateTimeFormat(locale, {
        timeZone: "America/Toronto",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(dateObj)
      /* Remove trailing punctuation Intl adds to some es-419 short month names */
      const cleanMonth = month.replace(/\.$/, "")
      formattedDate = `${weekday} ${day} ${cleanMonth}, ${time}`
    } catch {
      formattedDate = startsAt
    }
  }

  const displayTitle = formattedDate
    ? `${courseTitle} · ${formattedDate}`
    : courseTitle

  return (
    <div
      data-testid="session-doc-title"
      style={{
        fontFamily: '"Fredoka", system-ui, sans-serif',
        fontWeight: 600,
        fontSize: "20px",
        color: "var(--cff-ink, #1a0d24)",
        letterSpacing: "-0.01em",
        lineHeight: 1.3,
        padding: "0 0 16px 0",
        borderBottom: "1.5px solid var(--cff-border, #e8d8f2)",
        marginBottom: "24px",
      }}
    >
      {displayTitle}
    </div>
  )
}

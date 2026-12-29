import { getTranslations } from "next-intl/server"
import { ClientMessages } from "@/i18n/ClientMessages"
import { ClassList } from "@/components/storefront/classes/ClassList"
import { courseClassRows } from "@/components/storefront/classes/build-rows"
import { placeLine, type ClassPlace } from "@/components/storefront/classes/class-rows"
import type { SheetContext } from "@/components/storefront/classes/load-sheet-context"
import type { SessionSummary } from "@/modules/catalog"
import type { Locale, Money } from "@/modules/_shared"
import "@/components/storefront/classes/classes.css"

export interface SessionListProps {
  course: { id: string | number; slug: string; title: string; price: Money }
  sessions: SessionSummary[]
  locale: Locale
  /** Live seats left per session id (commerce.getAvailableSeats). */
  availability: Record<string, number>
  context: SheetContext
}

/** Each distinct place of the listed classes, once. */
function distinctPlaces(sessions: SessionSummary[]): ClassPlace[] {
  const seen = new Set<string>()
  const places: ClassPlace[] = []
  for (const s of sessions) {
    const line = placeLine(s.location)
    if (!line) continue
    const key = `${line}|${s.location.mapsUrl ?? ""}`
    if (seen.has(key)) continue
    seen.add(key)
    places.push(s.location)
  }
  return places
}

/**
 * The dated classes of one course: the same list and booking sheet as the home page,
 * with the place and its map link in view before anyone pays.
 */
export async function SessionList({ course, sessions, locale, availability, context }: SessionListProps) {
  const [t, th, tsh] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.course_detail" }),
    getTranslations({ locale, namespace: "storefront.home" }),
    getTranslations({ locale, namespace: "storefront.sheet" }),
  ])
  const rows = courseClassRows(course, sessions, availability, locale)
  const places = distinctPlaces(sessions)

  return (
    <section aria-labelledby="sessions-heading" className="cls-dates">
      <h2 id="sessions-heading" className="cls-h2">
        {th("classes_title")}
      </h2>

      {rows.length === 0 ? (
        <p className="cls-quiet" data-no-sessions>
          {t("no_sessions")}
        </p>
      ) : (
        <>
          {places.length > 0 ? (
            <ul className="cls-places-list" aria-label={t("place")}>
              {places.map((place) => (
                <li key={`${placeLine(place)}|${place.mapsUrl ?? ""}`} data-place>
                  <span>{placeLine(place)}</span>
                  {place.mapsUrl ? (
                    <>
                      {" · "}
                      <a href={place.mapsUrl} target="_blank" rel="noopener noreferrer">
                        {tsh("map")}
                        <span className="sr-only"> {tsh("new_tab")}</span>
                      </a>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          <ClientMessages locale={locale} scope="classSheet">
            <ClassList
              locale={locale}
              rows={rows}
              solo
              label={th("classes_title")}
              maxSeatsPerPurchase={context.maxSeatsPerPurchase}
              holdMinutes={context.holdMinutes}
              taxNote={context.taxNote}
              defaultEmail={context.defaultEmail}
            />
          </ClientMessages>
        </>
      )}
    </section>
  )
}

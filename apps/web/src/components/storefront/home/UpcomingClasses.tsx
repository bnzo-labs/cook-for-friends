import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { formatSessionDate } from "@/lib/storefront/format"
import type { Locale } from "@/modules/_shared"
import { CLASSES_ANCHOR } from "./HomeOpening"
import { classPrice, dateParts, startTime } from "./format"
import { HOME_CLASS_LIMIT } from "./upcoming-classes"
import type { HomeClasses } from "./load-classes"

function Chevron() {
  return (
    <svg className="home-chev" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * "Upcoming classes": a list by date, booking one tap away.
 * A class with free places leads to its booking (/cart?session=<id>); a full one leads to its course
 * page, where the waitlist form is. Published online courses sit under the dated ones.
 */
export async function UpcomingClasses({ locale, classes }: { locale: Locale; classes: HomeClasses }) {
  const t = await getTranslations({ locale, namespace: "storefront.home" })
  const { rows, total, online } = classes

  return (
    <section className="home-classes" id={CLASSES_ANCHOR} aria-labelledby="home-classes-title">
      <div className="home-head">
        <h2 id="home-classes-title">{t("classes_title")}</h2>
      </div>

      {rows.length === 0 ? (
        <p className="home-empty">{t("classes_empty")}</p>
      ) : (
        <ul className="home-list">
          {rows.map((row) => {
            const d = dateParts(row.startsAt, locale)
            const href = row.full
              ? { pathname: "/courses/[slug]" as const, params: { slug: row.courseSlug } }
              : { pathname: "/cart" as const, query: { session: row.sessionId } }
            const plural = row.seatsLeft === 1 ? "one" : "other"
            const places = row.few
              ? t(`places_few_${plural}`, { count: row.seatsLeft })
              : t(`places_${plural}`, { count: row.seatsLeft })
            return (
              <li
                key={row.sessionId}
                className={["home-course", row.full ? "full" : "", row.sameDay ? "same-day" : ""].filter(Boolean).join(" ")}
                data-session-id={row.sessionId}
                data-seats-left={row.seatsLeft}
              >
                <Link href={href} className="home-row">
                  <span className="sr-only">{formatSessionDate(row.startsAt, locale)}</span>
                  {row.sameDay ? null : (
                    <span className="home-date" aria-hidden="true">
                      <b>{d.day}</b>
                      <small>
                        {d.weekday}
                        <br />
                        {d.month}
                      </small>
                    </span>
                  )}
                  <span className="home-name">{row.courseTitle}</span>
                  <time className="home-time" dateTime={row.startsAt}>
                    {startTime(row.startsAt, locale)}
                  </time>
                  <span className={row.few ? "home-left few" : "home-left"}>
                    {row.full ? t("full") : places}
                  </span>
                  {row.full ? null : <span className="home-price">{classPrice(row.price, locale)}</span>}
                  <Chevron />
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {total > HOME_CLASS_LIMIT ? (
        <Link href="/courses" className="home-more">
          {t("see_all")}
        </Link>
      ) : null}

      {online.length > 0 ? (
        <ul className="home-list home-online" aria-label={t("online")}>
          {online.map((course) => (
            <li key={String(course.id)} className="home-course online">
              <Link
                href={{ pathname: "/courses/[slug]", params: { slug: course.slug } }}
                className="home-row"
              >
                <span className="home-date">{t("online")}</span>
                <span className="home-name">{course.title}</span>
                <span className="home-price">{classPrice(course.price, locale)}</span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

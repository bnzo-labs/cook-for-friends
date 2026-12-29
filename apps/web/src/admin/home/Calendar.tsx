import Link from "next/link"

import type { Lang, Strings } from "../frame/strings"
import type { CalendarClass } from "./calendar-data"
import { dayNumber, formatTime, monthDay, weekdayLong, weekdayShort } from "./format"
import type { CalendarWeeks } from "./week"

type Props = {
  weeks: CalendarWeeks
  byDay: Map<string, CalendarClass[]>
  openId: number | null
  classHref: (id: number) => string
  lang: Lang
  t: Strings
}

function Tile({ c, open, href, lang, t }: { c: CalendarClass; open: boolean; href: string; lang: Lang; t: Strings }) {
  return (
    <Link
      href={href}
      className={`cff-ev${c.cancelled ? " is-off" : ""}`}
      data-class-id={c.id}
      aria-current={open ? "true" : undefined}
      prefetch={false}
      scroll={false}
    >
      <span className="cff-ev__t">
        <span>{formatTime(c.startsAt, lang)}</span>
        {c.cancelled ? (
          <span>{t.cancelled}</span>
        ) : (
          <span>
            <span aria-hidden="true">
              {c.confirmed}/{c.capacity}
            </span>
            <span className="cff-vh">{t.seatsTaken(c.confirmed, c.capacity)}</span>
          </span>
        )}
      </span>
      <b>{c.courseTitle}</b>
    </Link>
  )
}

/**
 * Two weeks, Monday to Sunday. A list of days: a seven-column grid on wide screens,
 * a plain list by day on phones (days without a class are hidden there, except today).
 */
export function Calendar({ weeks, byDay, openId, classHref, lang, t }: Props) {
  const anyClass = weeks.days.some((d) => (byDay.get(d)?.length ?? 0) > 0)
  return (
    <div className="cff-cal-wrap">
      <ol className="cff-cal-head" aria-hidden="true">
        {weeks.days.slice(0, 7).map((d) => (
          <li key={d}>{weekdayShort(d, lang)}</li>
        ))}
      </ol>
      <ol className="cff-cal" aria-label={t.calendarCaption}>
        {weeks.days.map((day, i) => {
          const classes = byDay.get(day) ?? []
          const isToday = day === weeks.today
          const past = day < weeks.today
          const label = isToday ? `${t.today}, ${monthDay(day, lang)}` : i === 0 || day.endsWith("-01") ? monthDay(day, lang) : dayNumber(day)
          return (
            <li key={day} className={`cff-day${isToday ? " is-today" : ""}${past ? " is-past" : ""}${classes.length || isToday ? "" : " is-empty"}`}>
              <h3 className="cff-day__h" aria-current={isToday ? "date" : undefined}>
                <span className="cff-day__short" aria-hidden="true">{label}</span>
                <span className="cff-day__long">
                  {isToday ? `${t.today}, ` : ""}
                  {weekdayLong(day, lang)}, {monthDay(day, lang)}
                </span>
              </h3>
              {classes.map((c) => (
                <Tile key={c.id} c={c} open={openId === c.id} href={classHref(c.id)} lang={lang} t={t} />
              ))}
              {classes.length === 0 && isToday ? <p className="cff-day__none">{t.noClassDay}</p> : null}
            </li>
          )
        })}
      </ol>
      {!anyClass ? <p className="cff-cal-none">{t.noClassesPhone}</p> : null}
    </div>
  )
}

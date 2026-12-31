import { getTranslations } from "next-intl/server"

import { ClientMessages } from "@/i18n/ClientMessages"
import { dateParts } from "@/components/storefront/home/format"
import { longDay, timeRange } from "@/components/storefront/classes/class-rows"
import type { Locale } from "@/modules/_shared"

import type { SeatRow } from "../data"
import type { CancelContext } from "../sessions/types"
import { seatOrdinals, type ClassGroup } from "./group-seats"
import { accountPlaceLine } from "./place"
import { SeatLine, seatStateKey } from "./SeatLine"

export interface ClassRowsProps {
  groups: ClassGroup[]
  locale: Locale
  /** Accessible name of the list. */
  label: string
  /** Cancel data for upcoming classes; absent on past ones. */
  cancel?: CancelContext
}

/** A past class with one plain seat has nothing to say about it: the row alone is enough. */
const needsSeatLines = (g: ClassGroup): boolean =>
  g.upcoming || g.seats.length > 1 || g.seats.some((s: SeatRow) => seatStateKey(s) !== null)

async function ClassRow({ group, locale, cancel }: { group: ClassGroup; locale: Locale; cancel?: CancelContext }) {
  const t = await getTranslations({ locale, namespace: "portal.classes" })
  const d = dateParts(group.startsAt, locale)
  const place = accountPlaceLine(group.place)
  const ordinals = seatOrdinals(group.seats)
  return (
    <li className={group.allOff ? "acc-class off" : "acc-class"} data-class-row data-session-id={group.sessionId}>
      <span className="acc-date" aria-hidden="true">
        <b>{d.day}</b>
        <small>
          {d.weekday}
          <br />
          {d.month}
        </small>
      </span>
      <div className="acc-main">
        <h2 className="acc-name">{group.courseTitle}</h2>
        <p className="acc-time" data-class-when>
          <time dateTime={group.startsAt}>
            <span className="sr-only">{longDay(group.startsAt, locale)}, </span>
            {timeRange(group.startsAt, group.endsAt, locale)}
          </time>
        </p>
        {place || group.place.mapsUrl ? (
          <p className="acc-place" data-class-place>
            {place ? (
              <>
                <span className="sr-only">{t("place_label")} : </span>
                {place}
              </>
            ) : null}
            {group.place.mapsUrl ? (
              <>
                {place ? " · " : null}
                <a href={group.place.mapsUrl} target="_blank" rel="noopener noreferrer">
                  {t("map")}
                  <span className="sr-only"> {t("new_tab")}</span>
                </a>
              </>
            ) : null}
          </p>
        ) : null}
        {needsSeatLines(group) ? (
          <ul className="acc-seats" aria-label={t("seats_label")}>
            {group.seats.map((seat) => (
              <SeatLine key={String(seat.enrollmentId)} seat={seat} ordinal={ordinals[String(seat.enrollmentId)] ?? null} locale={locale} cancel={cancel} />
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  )
}

/** The classes as rows, one per class, in the look of the public class list. */
export function ClassRows({ groups, locale, label, cancel }: ClassRowsProps) {
  const list = (
    <ol className="acc-list" aria-label={label}>
      {groups.map((group) => (
        <ClassRow key={group.sessionId} group={group} locale={locale} cancel={cancel} />
      ))}
    </ol>
  )
  return cancel ? (
    <ClientMessages locale={locale} scope="sessions">
      {list}
    </ClientMessages>
  ) : (
    list
  )
}

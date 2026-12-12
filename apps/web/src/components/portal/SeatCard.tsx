import { getTranslations } from "next-intl/server"

import { Badge } from "@/components/ui/badge"
import { formatSessionDate, formatSessionTime } from "@/lib/storefront/format"
import type { Locale } from "@/modules/_shared"

import type { SeatRow } from "./data"
import { sessionDateParts } from "./format"
import { SeatCancel } from "./sessions/SeatCancel"
import type { CancelContext } from "./sessions/types"

const STATUS_VARIANT = { confirmed: "ok", cancelled: "danger", refunded: "neutral" } as const

export interface SeatCardProps {
  seat: SeatRow
  locale: Locale
  /** Cancel data for upcoming confirmed seats (sessions + dashboard pages). */
  cancel?: CancelContext
  heading?: "h2" | "h3"
}

/**
 * One seat. `[data-cancel-slot]` on upcoming confirmed rows holds the cancel
 * button, or the reason it is unavailable (W3-01b).
 */
export async function SeatCard({ seat, locale, cancel, heading: Heading = "h3" }: SeatCardProps) {
  const t = await getTranslations({ locale, namespace: "portal.sessions" })
  const date = formatSessionDate(seat.startsAt, locale)
  const time = formatSessionTime(seat.startsAt, seat.endsAt, locale)
  const parts = sessionDateParts(seat.startsAt, locale)
  const slot = seat.upcoming && seat.status === "confirmed"
  return (
    <li
      data-seat-row
      data-enrollment-id={seat.enrollmentId}
      data-status={seat.status}
      data-guest-seat={seat.isGuestSeat ? "true" : "false"}
      className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 py-5 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:gap-x-6"
    >
      <time dateTime={seat.startsAt} className={slot ? "text-primary" : "text-fg-muted"}>
        <span className="sr-only">{date}</span>
        <span aria-hidden="true" className="flex flex-col">
          <span className="font-display text-(length:--text-2xl) font-medium leading-none tabular-nums">{parts.day}</span>
          <span className="mt-1 text-sm font-medium">{parts.month}</span>
        </span>
      </time>
      <div className="flex min-w-0 flex-col gap-1">
        <Heading className="font-display text-lg font-medium leading-tight text-fg">{seat.courseTitle}</Heading>
        <p className="text-fg">
          <span aria-hidden="true">{parts.weekday}, </span>
          {time}
        </p>
        {seat.locationName ? (
          <p className="text-sm text-fg-muted">
            <span className="sr-only">{t("location_label")} : </span>
            {seat.locationName}
          </p>
        ) : null}
        <p className="break-words text-sm text-fg-muted">{t("order_label", { number: seat.orderNumber })}</p>
      </div>
      <div className="col-start-2 flex flex-col items-start gap-2 sm:col-start-3 sm:items-end">
        <div className="flex flex-wrap gap-2 sm:justify-end">
          <Badge variant={STATUS_VARIANT[seat.status]}>{t(`status.${seat.status}`)}</Badge>
          {seat.isGuestSeat ? (
            <Badge variant="outline" data-guest-badge>
              {seat.guestName ? t("guest_badge", { name: seat.guestName }) : t("guest_badge_unnamed")}
            </Badge>
          ) : null}
          {!seat.upcoming && seat.attendance !== "unknown" ? (
            <Badge variant="neutral">{t(`attendance.${seat.attendance}`)}</Badge>
          ) : null}
        </div>
        {slot ? (
          <div data-cancel-slot data-enrollment-id={seat.enrollmentId} data-booked-by-me={seat.bookedByMe ? "true" : "false"} className="flex flex-col items-start sm:items-end">
            {cancel ? <SeatCancel seat={seat} locale={locale} context={cancel} /> : null}
          </div>
        ) : null}
      </div>
    </li>
  )
}

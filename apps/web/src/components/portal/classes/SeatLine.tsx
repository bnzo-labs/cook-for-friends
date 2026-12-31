import { getTranslations } from "next-intl/server"

import type { Locale } from "@/modules/_shared"

import type { SeatRow } from "../data"
import { SeatCancel } from "../sessions/SeatCancel"
import type { CancelContext } from "../sessions/types"

export interface SeatLineProps {
  seat: SeatRow
  locale: Locale
  /** Cancel data for upcoming seats; absent on past classes. */
  cancel?: CancelContext
}

/** The word that says what became of a seat, or null while it is simply booked. */
export function seatStateKey(seat: SeatRow): "cancelled" | "refunded" | "present" | "absent" | null {
  if (seat.status !== "confirmed") return seat.status
  if (!seat.upcoming && (seat.attendance === "present" || seat.attendance === "absent")) return seat.attendance
  return null
}

/**
 * One person on one class: their name, what became of the seat, and the cancel action (or why there is none).
 * `[data-cancel-slot]` on upcoming confirmed seats holds the cancel button, or the reason it is unavailable.
 */
export async function SeatLine({ seat, locale, cancel }: SeatLineProps) {
  const t = await getTranslations({ locale, namespace: "portal.classes" })
  const state = seatStateKey(seat)
  const slot = seat.upcoming && seat.status === "confirmed"
  const name = seat.isOwnSeat ? t("you") : (seat.guestName ?? t("guest_unnamed"))
  return (
    <li
      data-seat-row
      data-enrollment-id={seat.enrollmentId}
      data-status={seat.status}
      data-guest-seat={seat.isGuestSeat ? "true" : "false"}
      tabIndex={-1}
      className="acc-seat"
    >
      <p className="acc-seat-who">
        {name}
        {state ? <span className="acc-seat-state">{t(`state.${state}`)}</span> : null}
      </p>
      {slot ? (
        <div data-cancel-slot data-enrollment-id={seat.enrollmentId} data-booked-by-me={seat.bookedByMe ? "true" : "false"} className="acc-slot">
          {cancel ? <SeatCancel seat={seat} locale={locale} context={cancel} /> : null}
        </div>
      ) : null}
    </li>
  )
}

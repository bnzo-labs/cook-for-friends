"use client"

import { useEffect, useRef } from "react"
import { useTranslations } from "next-intl"
import { BookingForm } from "../booking/BookingForm"
import { placesLimit } from "../booking/booking-state"
import { WaitlistForm } from "../waitlist/WaitlistForm"
import type { Locale } from "@/modules/_shared"
import { longDay, placeLine, timeRange, type ClassRowData } from "./class-rows"

export interface ClassSheetProps {
  locale: Locale
  row: ClassRowData
  maxSeatsPerPurchase: number
  holdMinutes: number
  taxNote: string
  defaultEmail: string
  /** Places asked for on the last class, kept from one class to the next. */
  wanted: number
  /** Checkout just said this class is full. */
  justFull: boolean
  dataEdge?: "top" | "bottom"
  onWanted: (quantity: number) => void
  onAvailability: (sessionId: string, left: number) => void
  /** A checkout is on its way: the close button waits. */
  busy: boolean
  onBusyChange: (busy: boolean) => void
  onClose: () => void
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path d="M4 4l10 10M14 4 4 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/**
 * The booking sheet: the class, its day and time in words, the place, then either the seats and the way to
 * payment, or (when the class is full) the waitlist form. The same markup sits beside the list and under a row.
 */
export function ClassSheet(props: ClassSheetProps) {
  const { row, locale } = props
  const t = useTranslations("storefront.sheet")
  const ref = useRef<HTMLDivElement>(null)
  const full = row.seatsLeft <= 0
  const place = placeLine(row.place)
  const day = longDay(row.startsAt, locale)

  // Opened by a choice: focus moves into the sheet, so the keyboard continues there. Also when the class
  // has just filled and the form the focus was in gives way to the waitlist.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    ref.current?.scrollIntoView({ block: "nearest" })
  }, [row.sessionId, props.justFull])

  return (
    <div
      ref={ref}
      id="class-sheet"
      className="cls-sheet"
      role="region"
      aria-labelledby="class-sheet-title"
      data-edge={props.dataEdge}
      aria-busy={props.busy}
      data-class-sheet
      data-session-id={row.sessionId}
      tabIndex={-1}
    >
      <div className="cls-sheet-head">
        <h3 id="class-sheet-title">{row.courseTitle}</h3>
        <p data-sheet-when>
          {day}, {timeRange(row.startsAt, row.endsAt, locale)}
        </p>
        {place ? (
          <p data-sheet-place>
            {place}
            {row.place.mapsUrl ? (
              <>
                {" · "}
                <a href={row.place.mapsUrl} target="_blank" rel="noopener noreferrer">
                  {t("map")}
                  <span className="sr-only"> {t("new_tab")}</span>
                </a>
              </>
            ) : null}
          </p>
        ) : null}
        <button type="button" className="cls-close" onClick={props.onClose} disabled={props.busy} aria-label={t("close")} data-sheet-close>
          <CloseIcon />
        </button>
      </div>

      {full ? (
        <>
          {props.justFull ? (
            <p role="status" className="cls-banner" data-just-full>
              {t("just_full")}
            </p>
          ) : null}
          <p className="cls-waiting">{t("full_note")}</p>
          <WaitlistForm key={row.sessionId} sessionId={row.sessionId} defaultEmail={props.defaultEmail} />
        </>
      ) : (
        <BookingForm
          key={row.sessionId}
          locale={locale}
          courseId={row.courseId}
          sessionId={Number(row.sessionId)}
          initialQuantity={props.wanted}
          maxQuantity={placesLimit(props.maxSeatsPerPurchase, row.seatsLeft)}
          soldOut={false}
          unitPriceCents={row.price.amount}
          holdMinutes={props.holdMinutes}
          currencyLocale={locale === "fr" ? "fr-CA" : "en-CA"}
          taxNote={props.taxNote}
          onQuantityChange={props.onWanted}
          onAvailability={(left) => props.onAvailability(row.sessionId, left)}
          onBusyChange={props.onBusyChange}
        />
      )}
    </div>
  )
}

export default ClassSheet

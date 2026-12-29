"use client"

import dynamic from "next/dynamic"
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react"
import { useTranslations } from "next-intl"
import { dateParts, startTime, classPrice } from "../home/format"
import { FEW_PLACES } from "../home/upcoming-classes"
import type { Locale } from "@/modules/_shared"
import { longDay, timeRange, type ClassRowData } from "./class-rows"
import { INITIAL_LIST_STATE, listReducer, liveRows, sheetEdge } from "./list-state"
import "./classes.css"

/** The sheet (seats, guest fields, waitlist form) loads when a class is first chosen, not with the page. */
const ClassSheet = dynamic(() => import("./ClassSheet"), { ssr: false, loading: () => <SheetLoading /> })

function SheetLoading() {
  const t = useTranslations("storefront.sheet")
  return (
    <p className="cls-loading" role="status">
      {t("loading")}
    </p>
  )
}

const BESIDE = "(min-width: 1080px)"
function subscribeBeside(onChange: () => void) {
  const query = window.matchMedia(BESIDE)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}
const besideNow = () => window.matchMedia(BESIDE).matches

export interface ClassListProps {
  locale: Locale
  rows: ClassRowData[]
  /** One course: the rows do not repeat its name, the time leads. */
  solo?: boolean
  maxSeatsPerPurchase: number
  holdMinutes: number
  taxNote: string
  /** Prefilled waitlist address of the signed-in customer; empty for visitors. */
  defaultEmail: string
  /** Accessible name of the list. */
  label: string
  /** Shown under the list, in the same column (links to more, online courses). */
  children?: ReactNode
}

function Chevron() {
  return (
    <svg className="home-chev" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * The dated classes as a list. Each row is a link (booking page, or class page when full), so it works without
 * JavaScript and in a new tab. With JavaScript, choosing a row opens the booking sheet: beside the list from 1080px,
 * under the chosen row below that.
 */
export function ClassList(props: ClassListProps) {
  const { locale, rows, solo = false } = props
  const t = useTranslations("storefront.home")
  const [state, dispatch] = useReducer(listReducer, INITIAL_LIST_STATE)
  const beside = useSyncExternalStore(subscribeBeside, besideNow, () => false)
  const live = useMemo(() => liveRows(rows, state.seats), [rows, state.seats])
  const rowRefs = useRef(new Map<string, HTMLAnchorElement>())
  const anchor = useRef<{ id: string; top: number } | null>(null)

  const chosen = live.find((r) => r.sessionId === state.chosenId) ?? null

  // Under a row, opening or closing a sheet above the tapped row must not push it away from the finger.
  useLayoutEffect(() => {
    const a = anchor.current
    anchor.current = null
    if (!a) return
    const el = rowRefs.current.get(a.id)
    if (el) window.scrollBy({ top: el.getBoundingClientRect().top - a.top, behavior: "instant" })
  }, [state.chosenId])

  const close = useCallback(() => {
    const id = state.chosenId
    dispatch({ type: "close" })
    if (id) requestAnimationFrame(() => rowRefs.current.get(id)?.focus())
  }, [state.chosenId])

  const onRowClick = (event: MouseEvent<HTMLAnchorElement>, row: ClassRowData) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    // A checkout is on its way: the row stays where it is until the answer comes.
    if (state.busy) return
    anchor.current = { id: row.sessionId, top: event.currentTarget.getBoundingClientRect().top }
    dispatch({ type: "choose", id: row.sessionId, beside })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !state.chosenId || event.defaultPrevented) return
    event.preventDefault()
    if (state.busy) return
    close()
  }

  const sheet = chosen ? (
    <ClassSheet
      locale={locale}
      row={chosen}
      maxSeatsPerPurchase={props.maxSeatsPerPurchase}
      holdMinutes={props.holdMinutes}
      taxNote={props.taxNote}
      defaultEmail={props.defaultEmail}
      wanted={state.wanted}
      justFull={state.justFull === chosen.sessionId}
      dataEdge={beside ? sheetEdge(live, chosen.sessionId) : undefined}
      onWanted={(quantity) => dispatch({ type: "wanted", quantity })}
      onAvailability={(id, left) => dispatch({ type: "seats", id, left })}
      busy={state.busy}
      onBusyChange={(busy) => dispatch({ type: "busy", busy })}
      onClose={close}
    />
  ) : null

  return (
    // The key handler is on the whole region so Escape works from the rows and from inside the sheet.
    <div className="cls-booking" onKeyDown={onKeyDown} data-solo={solo ? "" : undefined} aria-busy={state.busy} data-busy={state.busy ? "" : undefined}>
      <div className="cls-main">
        <ul className="home-list" aria-label={props.label}>
          {live.map((row) => {
            const full = row.seatsLeft <= 0
            const few = !full && row.seatsLeft <= FEW_PLACES
            const isChosen = row.sessionId === state.chosenId
            const d = dateParts(row.startsAt, locale)
            const plural = row.seatsLeft === 1 ? "one" : "other"
            const places = few
              ? t(`places_few_${plural}`, { count: row.seatsLeft })
              : t(`places_${plural}`, { count: row.seatsLeft })
            return (
              <li
                key={row.sessionId}
                className={["home-course", full ? "full" : "", row.sameDay ? "same-day" : "", isChosen ? "on" : ""]
                  .filter(Boolean)
                  .join(" ")}
                data-session-id={row.sessionId}
                data-seats-left={row.seatsLeft}
              >
                <a
                  href={row.href}
                  className="home-row"
                  ref={(el) => {
                    if (el) rowRefs.current.set(row.sessionId, el)
                    else rowRefs.current.delete(row.sessionId)
                  }}
                  aria-expanded={isChosen}
                  aria-controls={isChosen ? "class-sheet" : undefined}
                  onClick={(e) => onRowClick(e, row)}
                >
                  <span className="sr-only">{longDay(row.startsAt, locale)}</span>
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
                  {solo ? (
                    <time className="home-name" dateTime={row.startsAt}>
                      {timeRange(row.startsAt, row.endsAt, locale)}
                    </time>
                  ) : (
                    <>
                      <span className="home-name">{row.courseTitle}</span>
                      <time className="home-time" dateTime={row.startsAt}>
                        {startTime(row.startsAt, locale)}
                      </time>
                    </>
                  )}
                  <span className={few ? "home-left few" : "home-left"}>{full ? t("full") : places}</span>
                  {full ? null : <span className="home-price">{classPrice(row.price, locale)}</span>}
                  <Chevron />
                </a>
                {beside ? null : isChosen ? sheet : null}
              </li>
            )
          })}
        </ul>
        {props.children}
      </div>
      {beside ? <div className="cls-side">{sheet}</div> : null}
    </div>
  )
}

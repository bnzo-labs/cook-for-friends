import Link from "next/link"
import type { ReactNode } from "react"

import { Attendance, Cancel, EmailWaiting, PanelActions } from "../actions/PanelActions"
import { words } from "../actions/strings"
import { attendanceOpen } from "../SessionAttendees/attendance-open"
import type { Lang, Strings } from "../frame/strings"
import { formatTime, longDate, monthDay } from "./format"
import type { PanelData } from "./panel-data"
import { PanelFocus } from "./PanelFocus"

type Props = {
  data: PanelData | null
  /** The class could not be read (not the same as a class that does not exist). */
  loadFailed: boolean
  entry?: number | null
  classId: number
  closeHref: string
  admin: string
  lang: Lang
  t: Strings
}

export const PANEL_HEADING = "cff-panel-h"
const HEADING = PANEL_HEADING

function Close({ href, label, className }: { href: string; label: string; className: string }) {
  return (
    <Link href={href} className={className} prefetch={false} scroll={false}>
      {label}
    </Link>
  )
}

type FrameWords = { back: string; close: string }

/** The top of every side panel: a way back on phones, the heading (it gets focus) and Close. */
export function PanelHead({ closeHref, words, title, sub }: { closeHref: string; words: FrameWords; title: string; sub?: ReactNode }) {
  return (
    <>
      <div className="cff-panel__head">
        <Close href={closeHref} label={words.back} className="cff-btn cff-panel__back" />
        <h2 id={HEADING} tabIndex={-1}>{title}</h2>
        <Close href={closeHref} label={words.close} className="cff-btn cff-panel__close" />
      </div>
      {sub ? <p className="cff-panel__sub">{sub}</p> : null}
    </>
  )
}

/** A record that is gone or that failed to load. A failed load is an error, never "not found". */
export function PanelMissing(p: {
  entry?: number | null
  recordId: number
  kind: string
  closeHref: string
  words: FrameWords & { notFoundTitle: string; notFoundBody: string; notFoundBack: string; loadFailedTitle: string; loadFailedBody: string }
  loadFailed: boolean
}) {
  return (
    <section className="cff-panel" aria-labelledby={HEADING}>
      <PanelFocus entry={p.entry} recordId={p.recordId} kind={p.kind} headingId={HEADING} />
      <PanelHead closeHref={p.closeHref} words={p.words} title={p.loadFailed ? p.words.loadFailedTitle : p.words.notFoundTitle} />
      {p.loadFailed ? <p role="alert" className="cff-error">{p.words.loadFailedBody}</p> : <p>{p.words.notFoundBody}</p>}
      <p><Link href={p.closeHref} prefetch={false} scroll={false}>{p.words.notFoundBack}</Link></p>
    </section>
  )
}

/** The right column when a class is open. Unknown or deleted classes get a plain message. */
export function ClassPanel({ entry, data, loadFailed, classId, closeHref, admin, lang, t }: Props) {
  if (!data) {
    return (
      <PanelMissing
        entry={entry}
        recordId={classId}
        kind="class"
        closeHref={closeHref}
        loadFailed={loadFailed}
        words={{ ...t, loadFailedTitle: t.panel, loadFailedBody: t.panelLoadError }}
      />
    )
  }

  const a = words[lang]
  const open = attendanceOpen(data.startsAt)
  const day = longDate(data.day, lang)
  const mails = data.coming.map((p) => p.email).filter(Boolean)
  const holders = new Set(mails.map(email => email.trim().toLowerCase()))
  const pending = data.waiting.some(w => !w.notified && !holders.has(w.email.trim().toLowerCase()))
  const mailto = `mailto:?bcc=${encodeURIComponent(mails.join(","))}&subject=${encodeURIComponent(`${data.courseTitle}, ${monthDay(data.day, lang)}`)}`
  return (
    <section className="cff-panel" aria-labelledby={HEADING}>
      <PanelFocus entry={entry} recordId={classId} headingId={HEADING} />
      <PanelHead closeHref={closeHref} words={t} title={data.courseTitle} />
      <PanelActions key={data.id} id={data.id} settling={data.cancelled && Boolean(data.refundsPending || data.coming.length || data.waiting.length)} title={`${data.courseTitle}, ${day}`} lang={lang}>
        {data.cancelled ? <p className="cff-panel__off">{t.classCancelled} {data.refundsPending && a.queued}</p> : null}
        <dl className="cff-facts">
          <dt>{t.date}</dt>
          <dd>{longDate(data.day, lang)}</dd>
          <dt>{t.time}</dt>
          <dd>{formatTime(data.startsAt, lang)}</dd>
          <dt>{t.seats}</dt>
          <dd>{t.seatsLine(data.confirmed, data.left)}</dd>
        </dl>

        <section className="cff-sec" aria-labelledby="cff-panel-waiting">
          <h3 id="cff-panel-waiting">{t.waiting} <span className="cff-soft">{data.waiting.length}</span></h3>
          <ul className="cff-rows">
            {data.waiting.map((w, i) => (
              <li key={`${w.email}-${i}`}>
                <a href={`mailto:${w.email}`}>{w.email}</a>
                {w.notified && <span>{a.emailed}</span>}
                <span className="cff-soft">{t.waitingSince(monthDay(w.since, lang))}</span>
              </li>
            ))}
          </ul>
          <EmailWaiting id={data.id} lang={lang} reason={!data.upcoming ? "ended" : !pending ? "nobody" : !data.left ? "noSeats" : null} />
        </section>

        <section className="cff-sec" aria-labelledby="cff-panel-coming">
          <div className="cff-sec__head">
            <h3 id="cff-panel-coming">{t.coming} <span className="cff-soft">{data.coming.length}</span></h3>
            {mails.length ? <a href={mailto}>{t.emailEveryone}</a> : null}
          </div>
          {!open && !data.cancelled && data.coming.length > 0 && <p className="cff-soft">{a.opens} {day}.</p>}
          {data.coming.length ? (
            <ul className="cff-rows">
              {data.coming.map((p) => (
                <li key={p.enrollmentId}>
                  <b>{p.name}</b>
                  <span className="cff-contact">
                    {p.email ? <a href={`mailto:${p.email}`}>{p.email}</a> : null}
                    {p.phone ? <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a> : null}
                  </span>
                  {p.dietary ? <span className="cff-soft">{t.dietary}: {p.dietary}</span> : null}
                  {!data.cancelled && <div className="cff-acts">
                    {open && <Attendance person={p} lang={lang} />}
                    {data.upcoming && <Cancel person={p} lang={lang} />}
                  </div>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="cff-soft">{t.nobodyYet}</p>
          )}
        </section>

        <p className="cff-panel__open">
          <Link href={`${admin}/collections/sessions/${data.id}`} className="cff-btn is-lead" prefetch={false}>
            {t.openClass}
          </Link>
        </p>
        {data.upcoming && <Cancel lang={lang} />}
      </PanelActions>
    </section>
  )
}

import Link from "next/link"

import type { Lang, Strings } from "../frame/strings"
import { formatTime, longDate, monthDay } from "./format"
import type { PanelData } from "./panel-data"
import { PanelFocus } from "./PanelFocus"

type Props = {
  data: PanelData | null
  /** The class could not be read (not the same as a class that does not exist). */
  loadFailed: boolean
  classId: number
  closeHref: string
  admin: string
  lang: Lang
  t: Strings
}

const HEADING = "cff-panel-h"

function Close({ href, label, className }: { href: string; label: string; className: string }) {
  return (
    <Link href={href} className={className} prefetch={false} scroll={false}>
      {label}
    </Link>
  )
}

/** The right column when a class is open. Unknown or deleted classes get a plain message. */
export function ClassPanel({ data, loadFailed, classId, closeHref, admin, lang, t }: Props) {
  if (!data) {
    return (
      <section className="cff-panel" aria-labelledby={HEADING}>
        <PanelFocus classId={classId} headingId={HEADING} />
        <div className="cff-panel__head">
          <Close href={closeHref} label={t.back} className="cff-btn cff-panel__back" />
          <h2 id={HEADING} tabIndex={-1}>{loadFailed ? t.panel : t.notFoundTitle}</h2>
          <Close href={closeHref} label={t.close} className="cff-btn cff-panel__close" />
        </div>
        {loadFailed ? <p role="alert" className="cff-error">{t.panelLoadError}</p> : <p>{t.notFoundBody}</p>}
        <p><Link href={closeHref} prefetch={false} scroll={false}>{t.notFoundBack}</Link></p>
      </section>
    )
  }

  const mails = data.coming.map((p) => p.email).filter(Boolean)
  const mailto = `mailto:?bcc=${encodeURIComponent(mails.join(","))}&subject=${encodeURIComponent(`${data.courseTitle}, ${monthDay(data.day, lang)}`)}`
  return (
    <section className="cff-panel" aria-labelledby={HEADING}>
      <PanelFocus classId={classId} headingId={HEADING} />
      <div className="cff-panel__head">
        <Close href={closeHref} label={t.back} className="cff-btn cff-panel__back" />
        <h2 id={HEADING} tabIndex={-1}>{data.courseTitle}</h2>
        <Close href={closeHref} label={t.close} className="cff-btn cff-panel__close" />
      </div>
      {data.cancelled ? <p className="cff-panel__off">{t.classCancelled}</p> : null}
      <dl className="cff-facts">
        <dt>{t.date}</dt>
        <dd>{longDate(data.day, lang)}</dd>
        <dt>{t.time}</dt>
        <dd>{formatTime(data.startsAt, lang)}</dd>
        <dt>{t.seats}</dt>
        <dd>{t.seatsLine(data.confirmed, data.left)}</dd>
      </dl>

      {data.waiting.length ? (
        <section className="cff-sec" aria-labelledby="cff-panel-waiting">
          <h3 id="cff-panel-waiting">{t.waiting} <span className="cff-soft">{data.waiting.length}</span></h3>
          <ul className="cff-rows">
            {data.waiting.map((w, i) => (
              <li key={`${w.email}-${i}`}>
                <a href={`mailto:${w.email}`}>{w.email}</a>
                <span className="cff-soft">{t.waitingSince(monthDay(w.since, lang))}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="cff-sec" aria-labelledby="cff-panel-coming">
        <div className="cff-sec__head">
          <h3 id="cff-panel-coming">{t.coming} <span className="cff-soft">{data.coming.length}</span></h3>
          {mails.length ? <a href={mailto}>{t.emailEveryone}</a> : null}
        </div>
        {data.coming.length ? (
          <ul className="cff-rows">
            {data.coming.map((p, i) => (
              <li key={`${p.email}-${i}`}>
                <b>{p.name}</b>
                <span className="cff-contact">
                  {p.email ? <a href={`mailto:${p.email}`}>{p.email}</a> : null}
                  {p.phone ? <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a> : null}
                </span>
                {p.dietary ? <span className="cff-soft">{t.dietary}: {p.dietary}</span> : null}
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
    </section>
  )
}

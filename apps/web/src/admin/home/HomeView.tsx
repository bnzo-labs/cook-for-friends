import { AddLink } from "../add-class/AddLink"
import { AddPanel } from "../add-class/AddPanel"
import Link from "next/link"
import { redirect } from "next/navigation"
import type { AdminViewServerProps } from "payload"

import { isStaff } from "@/modules/identity"

import { canCreate } from "../frame/frame-data"
import { langOf, strings } from "../frame/strings"
import { Calendar } from "./Calendar"
import { fetchCalendarClasses, groupByDay, type CalendarClass } from "./calendar-data"
import { ClassPanel } from "./ClassPanel"
import { rangeLabel } from "./format"
import { fetchNeeds, type NeedsResult } from "./needs"
import { NeedsYou, needLines } from "./NeedsYou"
import { loadClassPanel, parseClassId, type PanelData } from "./panel-data"
import { resolveWeeks } from "./week"

/** `/admin`: two weeks of classes, with "Needs you" or the open class in the right column. */
export async function HomeView({ initPageResult, searchParams }: AdminViewServerProps) {
  const { req } = initPageResult
  const admin = req.payload.config.routes.admin || "/admin"
  if (!isStaff(req.user)) redirect(`${admin}/login`)

  const lang = langOf(req.i18n.language)
  const t = strings(lang)
  const weeks = resolveWeeks(searchParams?.week)
  const adding = searchParams?.add === "1"
  const classId = adding ? null : parseClassId(searchParams?.class)

  // The week and the open class live in the URL, so Back and links work.
  const href = (week: string | null, id: number | null) => {
    const q = new URLSearchParams()
    if (week) q.set("week", week)
    if (id) q.set("class", String(id))
    const qs = q.toString()
    return qs ? `${admin}?${qs}` : admin
  }
  const weekParam = weeks.isCurrent && !searchParams?.week ? null : weeks.start
  const classHref = (id: number) => href(weekParam, id)

  const logged = (what: string) => (e: unknown): null => {
    console.error(what, e instanceof Error ? e.name : "unknown")
    return null
  }
  const noNeeds: NeedsResult = { items: [], failed: false }
  const [loaded, needs, panelResult]: [CalendarClass[] | null, NeedsResult, { data: PanelData | null; failed: boolean }] = await Promise.all([
    fetchCalendarClasses(req.payload, weeks, lang, req).catch(logged("home.calendar.failed")),
    !adding && classId === null ? fetchNeeds(req.payload, req, lang) : Promise.resolve(noNeeds),
    classId === null
      ? Promise.resolve({ data: null, failed: false })
      : loadClassPanel(req, classId, lang).then(
          (data) => ({ data, failed: false }),
          (e: unknown) => {
            logged("home.panel.failed")(e)
            return { data: null, failed: true }
          },
        ),
  ])
  const failed = loaded === null
  const classes = loaded ?? []

  const byDay = groupByDay(classes)
  const lines = needLines(needs.items, admin, t, lang, classHref)
  const closeHref = href(weekParam, null)
  const last = weeks.days[weeks.days.length - 1] ?? weeks.start
  const open = adding || classId !== null

  return (
    <main className={`cff-view cff-home${open ? " has-panel" : ""}`}>
      <h1 className="cff-vh">{t.homeTitle}</h1>
      <aside className="cff-home__side" aria-label={open ? t.panel : t.needsYou}>
        {adding ? <AddPanel req={req} lang={lang} closeHref={closeHref} /> : classId !== null ? (
          <ClassPanel data={panelResult.data} loadFailed={panelResult.failed} classId={classId} closeHref={closeHref} admin={admin} lang={lang} t={t} />
        ) : (
          <NeedsYou lines={lines} failed={needs.failed} t={t} />
        )}
      </aside>
      <div className="cff-home__main">
        <div className="cff-bar">
          <h2>{rangeLabel(weeks.start, last, lang)}</h2>
          <span className="cff-bar__break" aria-hidden="true" />
          <Link href={href(weeks.prev, classId)} className="cff-btn" aria-label={t.prevWeek} prefetch={false} scroll={false}>
            <span className="cff-btn__long">{t.prevWeek}</span>
            <span className="cff-btn__short" aria-hidden="true">{t.prev}</span>
          </Link>
          <Link href={href(weeks.next, classId)} className="cff-btn" aria-label={t.nextWeek} prefetch={false} scroll={false}>
            <span className="cff-btn__long">{t.nextWeek}</span>
            <span className="cff-btn__short" aria-hidden="true">{t.next}</span>
          </Link>
          {!weeks.isCurrent ? (
            <Link href={href(null, classId)} className="cff-btn" prefetch={false} scroll={false}>
              {t.thisWeek}
            </Link>
          ) : null}
          {canCreate(initPageResult.permissions, "sessions") ? (
            <span className="cff-bar__main">
              <AddLink admin={admin}>{t.addClass}</AddLink>
            </span>
          ) : null}
        </div>
        {failed ? <p role="alert" className="cff-error">{t.loadError}</p> : null}
        <Calendar weeks={weeks} byDay={byDay} openId={classId} classHref={classHref} lang={lang} t={t} />
      </div>
    </main>
  )
}

export default HomeView

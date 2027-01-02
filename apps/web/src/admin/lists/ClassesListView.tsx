import { AddLink } from "../add-class/AddLink"
import { canCreate } from "../frame/frame-data"
import { formatTime, monthDay, weekdayShort } from "../home/format"
import type { Lang } from "../frame/strings"
import { CLASS_FILTERS, ticksOf, type ClassRow, type ClassStatus } from "./class-rules"
import { loadClassList, type ClassList } from "./classes-data"
import { DataTable, type Column } from "./DataTable"
import { isDrawer, logFailure, panelFor, payloadDrawerList, readyFor, type ListProps } from "./list-context"
import { listHref, parseFilter, type ListState } from "./list-params"
import { ListScreen } from "./ListScreen"
import { listWords } from "./strings"

type Words = ReturnType<typeof listWords>

export function Ticks({ confirmed, capacity }: { confirmed: number; capacity: number }) {
  const { total, filled } = ticksOf(confirmed, capacity)
  return (
    <span className="cff-ticks" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < filled ? "is-taken" : undefined} />
      ))}
    </span>
  )
}

const STATUS_TONE: Record<ClassStatus, string> = { cancelled: "", completed: "cff-soft", full: "", slow: "cff-amber", open: "cff-soft" }

export function classColumns(lang: Lang, w: Words): Column<ClassRow>[] {
  return [
    { key: "date", header: w.date, width: 96, cell: (r) => `${weekdayShort(r.day, lang)} ${monthDay(r.day, lang)}` },
    { key: "time", header: w.time, width: 92, cell: (r) => formatTime(r.startsAt, lang) },
    { key: "course", header: w.course, cell: (r) => <b>{r.courseTitle}</b> },
    { key: "ticks", header: w.seatsTaken, width: 124, tier: "wide", cell: (r) => <Ticks confirmed={r.confirmed} capacity={r.capacity} /> },
    { key: "taken", header: "", width: 68, cell: (r) => (r.status === "cancelled" ? "" : w.seatsOf(r.confirmed, r.capacity)) },
    { key: "left", header: w.left, width: 60, align: "end", cell: (r) => (r.status === "cancelled" ? "" : r.left) },
    { key: "status", header: w.status, width: 124, cell: (r) => <span className={STATUS_TONE[r.status]}>{w.classStatus[r.status]}</span> },
  ]
}

function ClassesTable({ list, openId, hrefOf, lang, w, caption }: { list: ClassList; openId: number | null; hrefOf: (id: number) => string; lang: Lang; w: Words; caption: string }) {
  return (
    <DataTable
      caption={caption}
      rows={list.rows}
      columns={classColumns(lang, w)}
      rowKey={(r) => String(r.id)}
      hrefOf={(r) => hrefOf(r.id)}
      idOf={(r) => r.id}
      isOpen={(r) => r.id === openId}
      card={(r) => ({
        title: r.courseTitle,
        right: <span className={STATUS_TONE[r.status]}>{w.classStatus[r.status]}</span>,
        line: `${weekdayShort(r.day, lang)} ${monthDay(r.day, lang)}, ${formatTime(r.startsAt, lang)}`,
        lineRight: r.status === "cancelled" ? undefined : w.seatsOf(r.confirmed, r.capacity),
      })}
    />
  )
}

/** The Classes list (`/admin/collections/sessions`). */
export async function ClassesListView(props: ListProps) {
  if (await isDrawer()) return payloadDrawerList(props)
  const r = await readyFor(props)
  const filter = parseFilter(r.rawFilter, CLASS_FILTERS)
  const base = `${r.admin}/collections/sessions`
  const state: ListState = { filter, page: r.page, openId: r.openId }
  const hrefWith = (patch: Partial<ListState>) => listHref(base, { ...state, ...patch }, CLASS_FILTERS[0])

  const [loaded, panel] = await Promise.all([
    loadClassList(props.payload, r.req, { filter, page: r.page, lang: r.lang }).catch(logFailure("classes.list.failed")),
    panelFor(r, hrefWith({ openId: null }), r.w.classesTitle),
  ])
  const counts = loaded?.counts
  const label = r.w.classFilter[filter]
  return (
    <ListScreen
      adding={props.searchParams?.add === "1" ? r : undefined}
      address={hrefWith({ page: loaded?.paging.page ?? r.page })}
      title={r.w.classesTitle}
      action={canCreate(props.permissions, "sessions") ? <AddLink admin={r.admin}>{r.t.addClass}</AddLink> : undefined}
      filtersLabel={r.w.filtersLabel}
      filters={CLASS_FILTERS.map((key) => ({ key, label: r.w.classFilter[key], count: counts?.[key] ?? 0, href: hrefWith({ filter: key, page: 1, openId: null }) }))}
      current={filter}
      note={r.w.classNote[filter]}
      error={loaded ? undefined : r.w.listError}
      empty={r.w.classEmpty[filter]}
      hasRows={(loaded?.rows.length ?? 0) > 0}
      body={loaded ? <ClassesTable list={loaded} openId={r.openId} hrefOf={(id) => hrefWith({ openId: id })} lang={r.lang} w={r.w} caption={r.w.tableCaption(r.w.classesTitle, label)} /> : null}
      paging={loaded?.paging ?? null}
      pageHref={(page) => hrefWith({ page, openId: null })}
      pageWords={{ range: loaded ? r.w.pageOf(loaded.paging.from, loaded.paging.to, loaded.paging.total) : "", label: r.w.pagination, prev: r.w.prevPage, next: r.w.nextPage }}
      panel={panel}
      panelLabel={r.t.panel}
    />
  )
}

export default ClassesListView

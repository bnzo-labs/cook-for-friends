import Link from "next/link"

import { monthDay, weekdayShort } from "../home/format"
import type { Lang } from "../frame/strings"
import { DataTable, type Column } from "./DataTable"
import { isDrawer, logFailure, panelFor, payloadDrawerList, readyFor, type ListProps } from "./list-context"
import { listHref, parseRecordId, parseFilter, type ListState } from "./list-params"
import { ListScreen } from "./ListScreen"
import { listWords } from "./strings"
import { loadWaitlist, WAITLIST_FILTERS, type WaitlistRow } from "./waitlist-data"

type Words = ReturnType<typeof listWords>

const personOf = (r: WaitlistRow) => r.name || r.email

function Person({ r }: { r: WaitlistRow }) {
  return r.name ? (
    <>
      <b>{r.name}</b> <span className="cff-soft">{r.email}</span>
    </>
  ) : (
    <b>{r.email}</b>
  )
}

function EntryLink({ r, admin, w, className }: { r: WaitlistRow; admin: string; w: Words; className?: string }) {
  return (
    <Link href={`${admin}/collections/waitlist-entries/${r.id}`} className={className ?? "cff-entrylink"} aria-label={w.openEntry(personOf(r))} prefetch={false}>
      {w.openEntryShort}
    </Link>
  )
}

function columns(lang: Lang, w: Words, admin: string): Column<WaitlistRow>[] {
  return [
    { key: "person", header: w.person, cell: (r) => <Person r={r} /> },
    { key: "course", header: w.course, width: 160, cell: (r) => r.courseTitle },
    { key: "date", header: w.classDate, width: 132, tier: "wide", cell: (r) => `${weekdayShort(r.day, lang)} ${monthDay(r.day, lang)}` },
    { key: "since", header: w.since, width: 124, tier: "roomy", cell: (r) => monthDay(r.since, lang) },
    { key: "left", header: w.left, width: 64, align: "end", tier: "roomy", cell: (r) => r.left },
    { key: "status", header: w.status, width: 112, cell: (r) => w.entryStatus[r.status] },
    { key: "open", header: "", width: 144, cell: (r) => <EntryLink r={r} admin={admin} w={w} /> },
  ]
}

/** The Waitlist (`/admin/collections/waitlist-entries`). A row opens its class; a named link opens the entry. */
export async function WaitlistListView(props: ListProps) {
  if (await isDrawer()) return payloadDrawerList(props)
  const r = await readyFor(props)
  const filter = parseFilter(r.rawFilter, WAITLIST_FILTERS)
  const base = `${r.admin}/collections/waitlist-entries`
  const entry = r.openId && parseRecordId(props.searchParams?.entry)
  const state: ListState = { filter, page: r.page, openId: r.openId }
  const hrefWith = (patch: Partial<ListState>) => listHref(base, { ...state, ...patch }, WAITLIST_FILTERS[0])

  const [loaded, panel] = await Promise.all([
    loadWaitlist(props.payload, r.req, { filter, page: r.page, lang: r.lang }).catch(logFailure("waitlist.list.failed")),
    panelFor(r, hrefWith({ openId: null }), r.w.waitlistTitle, entry),
  ])
  return (
    <ListScreen
      adding={props.searchParams?.add === "1" ? r : undefined}
      address={hrefWith({ page: loaded?.paging.page ?? r.page }) + (entry ? `&entry=${entry}` : "")}
      title={r.w.waitlistTitle}
      filtersLabel={r.w.filtersLabel}
      filters={WAITLIST_FILTERS.map((key) => ({ key, label: r.w.waitFilter[key], count: loaded?.counts[key] ?? 0, href: hrefWith({ filter: key, page: 1, openId: null }) }))}
      current={filter}
      note={r.w.waitNote[filter]}
      error={loaded ? undefined : r.w.listError}
      empty={r.w.waitEmpty[filter]}
      hasRows={(loaded?.rows.length ?? 0) > 0}
      body={
        loaded ? (
          <DataTable
            caption={r.w.tableCaption(r.w.waitlistTitle, r.w.waitFilter[filter])}
            rows={loaded.rows}
            columns={columns(r.lang, r.w, r.admin)}
            rowKey={(x) => String(x.id)}
            hrefOf={(x) => hrefWith({ openId: x.classId }) + `&entry=${x.id}`}
            idOf={(x) => x.classId}
            isOpen={(x) => x.classId === r.openId && (!entry || entry === x.id)}
            card={(x) => ({
              title: personOf(x),
              right: r.w.entryStatus[x.status],
              line: `${x.courseTitle}, ${weekdayShort(x.day, r.lang)} ${monthDay(x.day, r.lang)}`,
              lineRight: r.w.leftCount(x.left),
              action: <EntryLink r={x} admin={r.admin} w={r.w} />,
            })}
          />
        ) : null
      }
      paging={loaded?.paging ?? null}
      pageHref={(page) => hrefWith({ page, openId: null })}
      pageWords={{ range: loaded ? r.w.pageOf(loaded.paging.from, loaded.paging.to, loaded.paging.total) : "", label: r.w.pagination, prev: r.w.prevPage, next: r.w.nextPage }}
      panel={panel}
      panelLabel={r.t.panel}
    />
  )
}

export default WaitlistListView

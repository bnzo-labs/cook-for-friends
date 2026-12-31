import { redirect } from "next/navigation"
import type { AdminViewServerProps } from "payload"

import { isStaff } from "@/modules/identity"

import "../frame/frame.css"
import "../frame/pages.css"
import { InFrame } from "../frame/InFrame"
import { langOf, strings, type Strings } from "../frame/strings"
import { fetchRevenueStats, type RevenueStats } from "../views/dashboard-data"

// Same "$1,230.00" in both admin languages.
const money = () => {
  const f = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2 })
  return (cents: number) => f.format(cents / 100)
}

/** Change against the previous period, or null when that period had no revenue. */
export function delta(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null
}

function Change({ value, t }: { value: number | null; t: Strings }) {
  if (value === null) return <span className="cff-soft">{t.noPrevious}</span>
  const pct = Math.abs(Math.round(value * 100))
  const sign = value > 0 ? "+" : value < 0 ? "−" : ""
  return <span>{sign}{pct}%</span>
}

/**
 * `/admin/revenue`: the revenue figures that used to sit on the old home page.
 * Same calculation (`fetchRevenueStats`), same periods: this week and this month, Montréal time.
 */
export async function RevenueView(view: AdminViewServerProps) {
  const { req } = view.initPageResult
  const admin = req.payload.config.routes.admin || "/admin"
  if (!isStaff(req.user)) redirect(`${admin}/login`)

  const lang = langOf(req.i18n.language)
  const t = strings(lang)
  const fmt = money()

  let stats: RevenueStats | null = null
  try {
    stats = await fetchRevenueStats(req.payload, true, new Date(), req)
  } catch (e) {
    console.error("revenue.failed", e instanceof Error ? e.name : "unknown")
  }

  const rows = stats
    ? [
        { key: "week", label: t.weekRow, total: stats.weekTotal, orders: stats.weekOrders, change: delta(stats.weekTotal, stats.prevWeekTotal) },
        { key: "month", label: t.monthRow, total: stats.monthTotal, orders: stats.monthOrders, change: delta(stats.monthTotal, stats.prevMonthTotal) },
      ]
    : []

  return (
    <InFrame view={view}>
      <main className="cff-view cff-revenue">
        <h1>{t.revenueTitle}</h1>
        {!stats ? <p role="alert" className="cff-error">{t.revenueError}</p> : null}
        {stats ? (
          <>
            {stats.classesOnly ? <p className="cff-soft">{t.classesOnly}</p> : null}
            <table>
              <thead>
                <tr>
                  <th scope="col">{t.period}</th>
                  <th scope="col" className="is-num">{t.total}</th>
                  <th scope="col" className="is-num">{t.orderHeader}</th>
                  <th scope="col">{t.change}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} data-testid={`revenue-${r.key}`}>
                    <th scope="row">{r.label}</th>
                    <td className="is-num">{fmt(r.total)}</td>
                    <td className="is-num">{r.orders}</td>
                    <td><Change value={r.change} t={t} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </main>
    </InFrame>
  )
}

export default RevenueView

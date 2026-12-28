/* eslint-disable @next/next/no-html-link-for-pages */
import { redirect } from "next/navigation"
import type { AdminViewServerProps } from "payload"
import type { DessertOrder } from "@/payload-types"
import { loadPrep, prepDate, shiftDate } from "./prep"
import { Advance, Print } from "./PrepControls"
import { loadUpcomingDays } from "./upcoming"
import "./prep.css"

const labels = {
  es: {
    today: "Hoy", reload: "Recargar",
    title: "Preparación de postres", previous: "Día anterior", next: "Día siguiente", date: "Fecha",
    print: "Imprimir", summary: "Por entregar", empty: "No hay pedidos para este día.",
    pickup: "Recogida", delivery: "Entrega", paid: "Pagado", ready: "Listo", completed: "Completado",
    prepare: "Marcar como listo", finish: "Marcar como entregado", saving: "Guardando…",
    error: "No se pudo confirmar el cambio. Recargar para ver el estado actual.",
    upcoming: "Próximos días con pedidos", orders: ["pedido", "pedidos"], close: "Cerrar",
    handover: { title: (n: string) => `¿Marcar el pedido ${n} como entregado?`, line: "El pedido pasará a «Completado».", keep: "Todavía no" },
  },
  en: {
    today: "Today", reload: "Reload",
    title: "Dessert prep", previous: "Previous day", next: "Next day", date: "Date",
    print: "Print", summary: "To hand over", empty: "No orders for this day.",
    pickup: "Pickup", delivery: "Delivery", paid: "Paid", ready: "Ready", completed: "Completed",
    prepare: "Mark ready", finish: "Mark handed over", saving: "Saving…",
    error: "Change unconfirmed. Reload to check the current status.",
    upcoming: "Next days with orders", orders: ["order", "orders"], close: "Close",
    handover: { title: (n: string) => `Mark order ${n} as handed over?`, line: "The order will change to “Completed”.", keep: "Not yet" },
  },
  fr: {
    today: "Aujourd’hui", reload: "Recharger",
    title: "Préparation des desserts", previous: "Jour précédent", next: "Jour suivant", date: "Date",
    print: "Imprimer", summary: "À remettre", empty: "Aucune commande pour cette journée.",
    pickup: "Cueillette", delivery: "Livraison", paid: "Payée", ready: "Prête", completed: "Terminée",
    prepare: "Marquer comme prête", finish: "Marquer comme remise", saving: "Enregistrement…",
    error: "Modification non confirmée. Recharger pour vérifier le statut.",
    upcoming: "Prochaines journées avec commandes", orders: ["commande", "commandes"], close: "Fermer",
    handover: { title: (n: string) => `Marquer la commande ${n} comme remise ?`, line: "La commande passera à « Terminée ».", keep: "Pas encore" },
  },
}

function Lines({ lines }: Pick<DessertOrder, "lines">) {
  return <ul>{lines.map((line, i) => <li key={i}>
    <strong>{line.quantity} × </strong>{[line.name, line.flavour, line.size].filter(Boolean).join(" · ")}
  </li>)}</ul>
}

export async function PrepView({ initPageResult: { req } }: AdminViewServerProps) {
  const prep = await loadPrep(req)
  if (!prep) redirect("/admin/login")
  const { day, summary, windows } = prep
  const upcoming = await loadUpcomingDays(req, day)
  const lang = req.i18n.language
  const t = labels[lang === "fr" || lang === "en" ? lang : "es"]
  const isToday = day === prepDate(undefined)
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "full", timeZone: "UTC" }).format(new Date(day))
  return <main className="dessert-prep">
    <a href="/admin">← Admin</a>
    <h1>{t.title}<span>{isToday && t.today + " · "}{date}</span></h1>
    <nav>
      <a href={"?date=" + shiftDate(day, -1)}>← {t.previous}</a>
      <a href={"?date=" + shiftDate(day, 1)}>{t.next} →</a>
      <form method="get">
        <label>{t.date}<input type="date" name="date" required defaultValue={day} /></label>
        <button type="submit">{lang === "fr" ? "Afficher" : lang === "en" ? "Show" : "Ver"}</button>
      </form>
      {!isToday && <a href="/admin/dessert-prep">{t.today}</a>}
      <Print label={t.print} />
    </nav>
    {upcoming.length > 0 && <aside className="prep-upcoming" aria-labelledby="prep-upcoming">
      <h2 id="prep-upcoming">{t.upcoming}</h2>
      <ul>{upcoming.map(({ date: next, count }) => <li key={next}>
        <a href={"?date=" + next}>
          {new Intl.DateTimeFormat(lang, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(next))}
          <b>{count} {t.orders[count === 1 ? 0 : 1]}</b>
        </a>
      </li>)}</ul>
    </aside>}
    {!windows.length && <p>{t.empty}</p>}
    {summary.length > 0 && <section className="prep-summary"><h2>{t.summary}</h2><Lines lines={summary} /></section>}
    {windows.map(([slot, orders]) => <section key={slot}>
      <h2>{[...new Set(orders.map(order => order.window.label)), slot].join(" · ")}</h2>
      {orders.map(order => {
        const { status, id, method } = order
        if (status !== "paid" && status !== "ready" && status !== "completed") return null
        return <article key={id}>
          <header>
            <b data-badge={method}>{t[method]}</b>
            <strong><a href={"/admin/collections/dessert-orders/" + id}>{order.number}</a></strong>
            <b data-badge={status}>{status === "completed" && "✓ "}{t[status]}</b></header>
          <div>{order.name} · <a href={"tel:" + order.phone}>{order.phone}</a></div>
          {method === "delivery" && <div>{order.address} {order.postalCode}</div>}
          <Lines lines={order.lines} />
          {status !== "completed" && <Advance id={id} next={status === "paid" ? "ready" : "completed"}
            label={status === "paid" ? t.prepare : t.finish}
            confirm={status === "ready" ? {
              title: t.handover.title(order.number ?? ""), lines: [t.handover.line],
              confirm: t.finish, keep: t.handover.keep, close: t.close,
            } : undefined} error={t.error} reload={t.reload} saving={t.saving} />}
        </article>
      })}
    </section>)}
  </main>
}

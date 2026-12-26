/* eslint-disable @next/next/no-html-link-for-pages */
import { redirect } from "next/navigation"
import type { AdminViewServerProps } from "payload"
import type { DessertOrder } from "@/payload-types"
import { loadPrep, shiftDate } from "./prep"
import { Advance, Print } from "./PrepControls"
import "./prep.css"

const labels = {
  es: {
    title: "Preparación de postres", previous: "Día anterior", next: "Día siguiente", date: "Fecha",
    print: "Imprimir", summary: "Por entregar", empty: "No hay pedidos para este día.",
    pickup: "Recogida", delivery: "Entrega", paid: "Pagado", ready: "Listo", completed: "Completado",
    prepare: "Marcar como listo", finish: "Marcar como entregado", saving: "Guardando…",
    error: "No se pudo confirmar el cambio. Recargar para ver el estado actual.",
  },
  en: {
    title: "Dessert prep", previous: "Previous day", next: "Next day", date: "Date",
    print: "Print", summary: "To hand over", empty: "No orders for this day.",
    pickup: "Pickup", delivery: "Delivery", paid: "Paid", ready: "Ready", completed: "Completed",
    prepare: "Mark ready", finish: "Mark handed over", saving: "Saving…",
    error: "Change unconfirmed. Reload to check the current status.",
  },
  fr: {
    title: "Préparation des desserts", previous: "Jour précédent", next: "Jour suivant", date: "Date",
    print: "Imprimer", summary: "À remettre", empty: "Aucune commande pour cette journée.",
    pickup: "Cueillette", delivery: "Livraison", paid: "Payée", ready: "Prête", completed: "Terminée",
    prepare: "Marquer comme prête", finish: "Marquer comme remise", saving: "Enregistrement…",
    error: "Modification non confirmée. Recharger pour vérifier le statut.",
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
  const lang = req.i18n.language
  const t = labels[lang === "fr" || lang === "en" ? lang : "es"]
  return <main className="dessert-prep">
    <a href="/admin">← Admin</a>
    <h1>{t.title} · {day}</h1>
    <nav>
      <a href={"?date=" + shiftDate(day, -1)}>← {t.previous}</a>
      <form method="get"><input aria-label={t.date} type="date" name="date" required defaultValue={day} />
        <button type="submit">{lang === "fr" ? "Afficher" : lang === "en" ? "Show" : "Ver"}</button></form>
      <a href={"?date=" + shiftDate(day, 1)}>{t.next} →</a>
      <Print label={t.print} />
    </nav>
    {!windows.length && <p>{t.empty}</p>}
    {summary.length > 0 && <section><h2>{t.summary}</h2><Lines lines={summary} /></section>}
    {windows.map(([slot, orders]) => <section key={slot}>
      <h2>{slot}</h2>
      {orders.map(order => {
        const { status, id, method } = order
        if (status !== "paid" && status !== "ready" && status !== "completed") return null
        return <article key={id}>
          <header><strong>{t[method]} · <a href={"/admin/collections/dessert-orders/" + id}>{order.number}</a></strong>
            <b>{status === "completed" && "✓ "}{t[status]}</b></header>
          {order.name} · <a href={"tel:" + order.phone}>{order.phone}</a>
          {method === "delivery" && <div>{order.address} {order.postalCode}</div>}
          <Lines lines={order.lines} />
          {status !== "completed" && <Advance id={id} next={status === "paid" ? "ready" : "completed"}
            label={status === "paid" ? t.prepare : t.finish} error={t.error} saving={t.saving} />}
        </article>
      })}
    </section>)}
  </main>
}

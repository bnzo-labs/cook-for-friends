import type { PayloadRequest } from "payload"
import { strings, type Lang } from "../frame/strings"
import { contentLocale, fallbackLocaleOf } from "../home/calendar-data"
import { PanelHead, PANEL_HEADING } from "../home/ClassPanel"
import { AddForm } from "./AddForm"
import { labels } from "./strings"
import "./form.css"

export async function AddPanel({ req, lang, closeHref }: { req: PayloadRequest; lang: Lang; closeHref: string }) {
  const locale = contentLocale(lang)
  const t = strings(lang)
  const admin = req.payload.config.routes.admin || "/admin"
  const result = await req.payload.find({
    collection: "courses", req, overrideAccess: false, depth: 0, pagination: false, sort: "title",
    locale, fallbackLocale: fallbackLocaleOf(locale),
    where: { format: { equals: "in_person" } },
    select: { title: true, price: true, _status: true, status: true, stripeSyncStatus: true, stripePriceId: true },
  }).catch(() => null)
  return (
    <section className="cff-panel" aria-labelledby={PANEL_HEADING}>
      <PanelHead closeHref={closeHref} words={t} title={t.addClass} />
      {result ? (
        <AddForm admin={admin} lang={lang} heading={PANEL_HEADING} courses={result.docs.map(c => ({
          id: c.id, title: c.title, price: c.price, draft: c._status !== "published" || c.status !== "published", sync: c.stripeSyncStatus !== "synced" || !c.stripePriceId,
        }))} />
      ) : (
        <>
          <p className="cff-error" role="alert">{labels[lang].failedLoad}</p>
          <a className="cff-create-more" href={admin + "/collections/sessions/create"}>{labels[lang].more}</a>
        </>
      )}
    </section>
  )
}

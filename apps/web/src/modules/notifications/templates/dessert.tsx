import React from "react"
import { render, toPlainText } from "@react-email/components"
import fr from "@/i18n/messages/fr.json"
import en from "@/i18n/messages/en.json"
import type { Locale } from "@/modules/_shared"
import type { EmailData } from "../types"

export async function renderDessert(locale: Locale, d: EmailData["dessert-order"]) {
  const copy = { fr, en }[locale].dessertEmail
  const owner = d.kind === "owner"
  const lang = owner ? "es" : locale
  const labels = owner ? { pickup: "Recogida", delivery: "Entrega", fee: "Gastos de entrega", gst: "GST", qst: "QST" } : copy
  const format = new Intl.NumberFormat(lang === "es" ? "es-MX" : lang + "-CA", { style: "currency", currency: "CAD" })
  const money = (amount: number) => format.format(amount / 100)
  const title = owner ? "Nuevo pedido de postres" : d.kind === "paid" ? copy.paid : copy.cancelled
  const subject = title + " · " + d.number
  const html = await render(
    <html lang={lang}>
      <body>
        <h1>{subject}</h1>
        {"lines" in d ? (
          <>
            {owner && <p>{d.contact}</p>}
            <p>{labels[d.method]} · {d.date} · {d.window}<br />{d.address}</p>
            <ul>
              {d.lines.map((line, index) => (
                <li key={index}>{line.quantity} × {[line.name, line.flavour, line.size].filter(Boolean).join(" · ")} — {money(line.quantity * line.unitPrice)}</li>
              ))}
            </ul>
            <p>{labels.fee} {money(d.deliveryFee)}<br />{labels.gst} {money(d.taxGst)}<br />{labels.qst} {money(d.taxQst)}</p>
          </>
        ) : (
          <p>{d.kind === "oversell" && copy.full} {d.total > 0 && copy.refund}</p>
        )}
        <p><strong>Total {money(d.total)}</strong></p>
      </body>
    </html>,
  )
  return { html, subject, text: toPlainText(html) }
}

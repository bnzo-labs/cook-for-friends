import { EmailLayout, Heading, BodyText, Muted, CONTACT_EMAIL } from "./shared"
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
  const title = owner ? "Nuevo pedido de postres" : d.kind === "paid" ? copy.paid : d.kind === "refunded" ? copy.refunded : copy.cancelled
  const subject = title + " · " + d.number
  const { contact, footer } = { fr, en }[locale].notifications.oversellRefund
  let details: React.ReactNode
  if ("lines" in d) {
    const date = new Intl.DateTimeFormat(lang === "es" ? "es" : locale + "-CA", {
      dateStyle: "long",
      timeZone: "UTC",
    }).format(new Date(d.date.slice(0, 10) + "T00:00:00Z"))
    details = (
      <>
        <BodyText>
          {labels[d.method]} · {date}{owner && !d.orderId && ` (${d.date})`} · {d.window}
          <br />{d.address}
        </BodyText>
        <ul>
          {d.lines.map((line, index) => (
            <li key={index}>
              {line.quantity} × {[line.name, line.flavour, line.size].filter(Boolean).join(" · ")}
              {" — "}{money(line.quantity * line.unitPrice)}
            </li>
          ))}
        </ul>
        <BodyText>
          {labels.fee} {money(d.deliveryFee)}<br />
          {(d.chargeTaxes || d.taxGst > 0 || d.taxQst > 0) && (
            <>
              {labels.gst} {money(d.taxGst)}<br />
              {labels.qst} {money(d.taxQst)}
            </>
          )}
        </BodyText>
      </>
    )
  } else {
    details = d.kind === "refunded"
      ? <BodyText>{copy.refundedAmount.replace("{amount}", money(d.amount))}{d.amount < d.total && " " + copy.refundedEarlier}</BodyText>
      : <BodyText>{d.kind === "oversell" && copy.full} {d.total > 0 && copy.refund}</BodyText>
  }
  const total = (
    <BodyText>
      <strong>{d.kind === "refunded" ? `${copy.refundedLabel} ${money(d.amount)}` : `Total ${money(d.total)}`}</strong>
    </BodyText>
  )
  let email
  if (d.kind === "owner") {
    let adminUrl
    if (d.orderId) {
      const { clientEnv } = await import("@/lib/env")
      adminUrl = new URL("/admin/collections/dessert-orders/" + d.orderId, clientEnv.NEXT_PUBLIC_SITE_URL).href
    }
    email = (
      <html lang="es">
        <body>
          <h1>{subject}</h1>
          {d.contact?.split("\n").map((value, i) => <p key={i}>{value}</p>)}
          {details}
          {total}
          {adminUrl && <a href={adminUrl}>Ver pedido</a>}
        </body>
      </html>
    )
  } else {
    email = (
      <EmailLayout locale={locale} preview={subject} footer={footer}>
        <Heading>{subject}</Heading>
        {details}
        {total}
        <Muted>{contact.replace("{email}", CONTACT_EMAIL)}</Muted>
      </EmailLayout>
    )
  }
  const html = await render(email)
  return { html, subject, text: toPlainText(html) }
}

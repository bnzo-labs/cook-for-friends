import React from "react"
import { render, toPlainText } from "@react-email/components"
import fr from "@/i18n/messages/fr.json"
import en from "@/i18n/messages/en.json"
import type { Locale } from "@/modules/_shared"
import type { EmailData } from "../types"

export async function renderCakeOwner(d: EmailData["cake-request-owner"]) {
  const subject = "Nueva solicitud de presupuesto para un pastel"
  const html = await render(
    <html lang="es">
      <body>
        <h1>{subject}</h1>
        <p>
          Nombre: {d.name}
          <br />
          Teléfono: {d.phone}
          <br />
          Correo: {d.email}
          <br />
          Idioma: {d.locale}
        </p>
        <p>
          Evento: {d.eventType} {d.eventTypeOther}
          <br />
          Fecha: {d.eventDate}
          <br />
          Personas: {d.guests}
        </p>
        <p style={{ whiteSpace: "pre-wrap" }}>Idea: {d.idea}</p>
        <a href={d.adminUrl}>Abrir solicitud</a>
      </body>
    </html>,
  )
  return { html, subject, text: toPlainText(html) }
}

export async function renderCakeReceived(locale: Locale, d: EmailData["cake-request-received"]) {
  const subject = { fr, en }[locale].quotes.subject
  const html = await render(
    <html lang={locale}>
      <body>
        <h1>{subject}</h1>
        <p>{d.name},</p>
        <p style={{ whiteSpace: "pre-wrap" }}>{d.confirmationText}</p>
      </body>
    </html>,
  )
  return { html, subject, text: toPlainText(html) }
}

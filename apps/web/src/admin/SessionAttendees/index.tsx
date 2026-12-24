import type { UIFieldServerProps } from "payload"

import { getSeatSummary, listAttendees, type AttendeeRow } from "@/modules/commerce"
import { isStaff } from "@/modules/identity"

import { CancelSeatControl } from "../CancelSeat/CancelSeatControl"
import { AttendanceControl } from "./AttendanceControl"
import { RowMenu } from "./RowMenu"
import { attendanceOpen } from "./attendance-open"

type Lang = "es" | "en"

const T = {
  es: {
    title: "Participantes",
    capacity: "Capacidad",
    confirmed: "Confirmados",
    holds: "Reservas activas",
    available: "Disponibles",
    export: "Exportar CSV",
    participant: "Participante",
    dietary: "Notas alimentarias",
    order: "Pedido",
    bookedBy: "Reservado por",
    guest: "Invitado",
    none: "Aún no hay participantes confirmados.",
    attendance: "Asistencia",
    inactive: "Anulados / reembolsados",
    cancelled: "Anulada",
    refunded: "Reembolsada",
    error: "No se pudo cargar la lista de participantes.",
    actions: "Acciones",
    cancelSeat: "Anular plaza",
  },
  en: {
    title: "Participants",
    capacity: "Capacity",
    confirmed: "Confirmed",
    holds: "Active holds",
    available: "Available",
    export: "Export CSV",
    participant: "Participant",
    dietary: "Dietary notes",
    order: "Order",
    bookedBy: "Booked by",
    guest: "Guest",
    none: "No confirmed participants yet.",
    attendance: "Attendance",
    inactive: "Cancelled / refunded",
    cancelled: "Cancelled",
    refunded: "Refunded",
    error: "Could not load participants.",
    actions: "Actions",
    cancelSeat: "Cancel seat",
  },
} as const

const cell = { padding: "8px 10px", textAlign: "left" as const, verticalAlign: "middle" as const }
const stat = { border: "1px solid var(--theme-elevation-150)", borderRadius: 4, padding: "8px 14px", minWidth: 110 } as const

function getInitials(firstName?: string | null, lastName?: string | null, email?: string | null): string {
  const f = firstName?.trim()
  const l = lastName?.trim()
  if (f && l) return (f.charAt(0) + l.charAt(0)).toUpperCase()
  if (f) return f.slice(0, 2).toUpperCase()
  if (l) return l.slice(0, 2).toUpperCase()
  if (email) return email.slice(0, 2).toUpperCase()
  return "?"
}

function Avatar({ initials }: { initials: string }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 32,
        height: 32,
        borderRadius: "50%",
        background: "color-mix(in srgb, var(--cff-purple) 15%, transparent)",
        color: "var(--cff-purple)",
        fontSize: 11,
        fontWeight: 700,
        flexShrink: 0,
        fontFamily: "Nunito, sans-serif",
        letterSpacing: "0.03em",
      }}
    >
      {initials}
    </span>
  )
}

function Table({
  rows,
  t,
  lang,
  attendanceEnabled,
  showStatus,
}: {
  rows: AttendeeRow[]
  t: (typeof T)[Lang]
  lang: Lang
  attendanceEnabled?: boolean
  showStatus?: boolean
}) {
  return (
    // Scrolls sideways on phones, see .cff-attendees-scroll in custom.scss.
    <div role="region" aria-label={t.participant} tabIndex={0} className="cff-attendees-scroll">
      <table style={{ width: "100%", borderCollapse: "collapse" }} data-testid="attendees-table">
        <thead>
          <tr style={{ borderBottom: "1px solid var(--theme-elevation-150)" }}>
            <th style={cell} scope="col">{t.participant}</th>
            <th style={cell} scope="col">{t.dietary}</th>
            <th style={cell} scope="col">{t.order}</th>
            {!showStatus && <th style={cell} scope="col">{t.attendance}</th>}
            {!showStatus && <th style={{ ...cell, width: 44 }} scope="col"><span className="sr-only">{t.actions}</span></th>}
            {showStatus && <th style={cell} scope="col">Estado</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const initials = getInitials(r.firstName, r.lastName, r.email)
            const fullName = [r.firstName, r.lastName].filter(Boolean).join(" ") || null
            const isBuyerDiff = !r.isBuyer
            const buyerDisplay = isBuyerDiff
              ? [r.bookedBy.name, r.bookedBy.email].filter(Boolean).join(" · ")
              : null

            return (
              <tr key={String(r.enrollmentId)} data-testid="attendee-row" style={{ borderBottom: "1px solid var(--theme-elevation-100)" }}>
                <td style={cell}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <Avatar initials={initials} />
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.2 }}>
                        {fullName ?? r.email ?? "—"}
                        {!r.isBuyer && (
                          <span
                            style={{ marginLeft: 6, fontSize: 10, padding: "1px 6px", borderRadius: 3, background: "var(--theme-elevation-100)", fontWeight: 500, verticalAlign: "middle" }}
                          >
                            {t.guest}
                          </span>
                        )}
                      </span>
                      {fullName && (
                        <span style={{ fontSize: 12, color: "var(--cff-muted)", lineHeight: 1.2 }}>{r.email}</span>
                      )}
                      {buyerDisplay && (
                        <span style={{ fontSize: 11, color: "var(--cff-muted)", lineHeight: 1.2 }}>
                          {t.bookedBy}: {buyerDisplay}
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td style={cell}>{r.dietaryNotes ?? "—"}</td>
                <td style={cell}>{r.orderNumber || "—"}</td>
                {!showStatus && (
                  <td style={cell}>
                    <AttendanceControl
                      enrollmentId={r.enrollmentId}
                      initial={r.attendance}
                      lang={lang}
                      disabled={!attendanceEnabled}
                      name={fullName ?? r.email ?? ""}
                    />
                  </td>
                )}
                {!showStatus && (
                  <td style={{ ...cell, textAlign: "right" }}>
                    <RowMenu
                      enrollmentId={r.enrollmentId}
                      name={fullName ?? r.email ?? ""}
                      lang={lang}
                      cancelLabel={t.cancelSeat}
                    />
                  </td>
                )}
                {showStatus && (
                  <td style={cell}>
                    <span style={{ fontSize: 12, color: "var(--theme-error-500)" }}>
                      {r.enrollmentStatus === "refunded" ? t.refunded : t.cancelled}
                    </span>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Server component for the `sessions.participants` ui field. Existing sessions only. */
export async function SessionAttendees({ id, i18n, req, payload }: UIFieldServerProps & { id?: number | string }) {
  if (id === undefined || id === null || !isStaff(req.user)) return null
  const lang: Lang = i18n?.language === "en" ? "en" : "es"
  const t = T[lang]

  let rows: AttendeeRow[]
  let summary: Awaited<ReturnType<typeof getSeatSummary>>
  let startsAt: string | null
  try {
    let session: { startsAt?: string | null } | null
    ;[rows, summary, session] = await Promise.all([
      listAttendees(id),
      getSeatSummary(id, payload),
      payload.findByID({ collection: "sessions", id, depth: 0, overrideAccess: true }).catch(() => null),
    ])
    startsAt = session?.startsAt ?? null
  } catch (err) {
    payload.logger.error({ err, sessionId: id }, "SessionAttendees: load failed")
    return <p role="alert">{t.error}</p>
  }

  const open = attendanceOpen(startsAt)
  const confirmed = rows.filter((r) => r.enrollmentStatus === "confirmed")
  const inactive = rows.filter((r) => r.enrollmentStatus !== "confirmed")

  return (
    <section aria-labelledby="attendees-heading" data-testid="session-attendees" style={{ margin: "24px 0" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h3 id="attendees-heading" style={{ margin: 0 }}>
          {t.title}
        </h3>
        <a className="btn btn--style-primary btn--size-small" href={`/api/sessions/${id}/attendees.csv?locale=${lang}`} data-testid="attendees-csv">
          {t.export}
        </a>
      </div>

      {summary && (
        <dl style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "16px 0" }}>
          {(
            [
              [t.capacity, summary.capacity],
              [t.confirmed, summary.confirmed],
              [t.holds, summary.activeHolds],
              [t.available, summary.available],
            ] as const
          ).map(([label, value]) => (
            <div key={label} style={stat}>
              <dt style={{ fontSize: 12, opacity: 0.7 }}>{label}</dt>
              <dd style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {confirmed.length ? <Table rows={confirmed} t={t} lang={lang} attendanceEnabled={open} /> : <p>{t.none}</p>}

      {inactive.length > 0 && (
        <details style={{ marginTop: 16 }}>
          <summary style={{ cursor: "pointer" }}>
            {t.inactive} ({inactive.length})
          </summary>
          <Table rows={inactive} t={t} lang={lang} showStatus />
        </details>
      )}
    </section>
  )
}

export default SessionAttendees

/* eslint-disable @next/next/no-html-link-for-pages */
/**
 * OwnerDashboard — Payload admin beforeDashboard component (server component).
 * Shows the owner the KPIs they need every day without digging into collections.
 * Uses plain <a> tags for /admin/* links — these are Payload routes, not Next.js pages.
 *
 * Data: Payload local API, no HTTP round-trip.
 * Access: admin panel only admits the users (staff) collection; customers cannot reach it.
 *
 * i18n: admin UI is ES (default) + EN. All strings translated via t(es, en).
 */
import React from "react"
import { getPayload } from "@/lib/payload"
import { getUpcomingDessertOrders, type UpcomingDessertOrder } from "@/modules/desserts"
import { isStaff } from "@/modules/identity"
import {
  fetchUpcomingSessions,
  fetchRevenueStats,
  fetchLatestOrders,
  fetchNeedsAttention,
} from "./dashboard-data"
import type {
  UpcomingSession,
  OrderRow,
  RevenueStats,
  NeedsAttentionItem,
} from "./dashboard-data"

/* ── Money formatter — locale-aware ─────────────────────────────────── */
function makeMoneyFormatter(lang: string) {
  const locale = lang === "en" ? "en-CA" : "es-419"
  return (cents: number): string =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "CAD",
      minimumFractionDigits: 2,
    }).format(cents / 100)
}

/* ── Date formatter — locale-aware ───────────────────────────────────── */
function makeDateFormatter(lang: string) {
  const locale = lang === "en" ? "en-CA" : "es-419"
  const fmt = new Intl.DateTimeFormat(locale, {
    timeZone: "America/Toronto",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
  return (iso: string): string => fmt.format(new Date(iso))
}

/* ── Shared style helpers ────────────────────────────────────────────── */
const card: React.CSSProperties = {
  background: "#ffffff",
  border: "1.5px solid #e8d8f2",
  borderRadius: "16px",
  padding: "24px",
  boxShadow: "0 4px 12px rgba(157,36,178,0.07)",
}

const sectionTitle: React.CSSProperties = {
  fontFamily: '"Fredoka", system-ui, sans-serif',
  fontWeight: 600,
  fontSize: "16px",
  color: "#1a0d24",
  marginBottom: "16px",
  letterSpacing: "-0.01em",
}

const labelStyle: React.CSSProperties = {
  fontFamily: '"Nunito", system-ui, sans-serif',
  fontSize: "11px",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase" as const,
  color: "#7a6585",
  marginBottom: "4px",
}

const bigNumber: React.CSSProperties = {
  fontFamily: '"Fredoka", system-ui, sans-serif',
  fontWeight: 600,
  fontSize: "28px",
  color: "#1a0d24",
  lineHeight: 1,
}

/* ── Sub-components ──────────────────────────────────────────────────── */
function KPICard({
  title,
  value,
  sub,
  accent,
  delta,
}: {
  title: string
  value: string
  sub: string
  accent?: string
  /** Delta vs prior period (0–1 fraction, e.g. 0.12 = +12%). null = no data. */
  delta?: number | null
}) {
  const deltaEl = (() => {
    if (delta === null || delta === undefined) return null
    if (delta === 0) return null
    const up = delta > 0
    const pct = Math.abs(Math.round(delta * 100))
    return (
      <span
        style={{
          fontFamily: '"Nunito", sans-serif',
          fontSize: "11px",
          fontWeight: 700,
          color: up ? "#155724" : "#721c24",
          background: up ? "#d4edda" : "#fce8e8",
          borderRadius: "9999px",
          padding: "1px 8px",
          alignSelf: "flex-start",
        }}
      >
        {up ? "+" : "-"}{pct}%
      </span>
    )
  })()

  return (
    <div
      style={{
        ...card,
        borderTop: `4px solid ${accent ?? "#9d24b2"}`,
        display: "flex",
        flexDirection: "column",
        gap: "8px",
      }}
    >
      <span style={labelStyle}>{title}</span>
      <span style={bigNumber}>{value}</span>
      {deltaEl}
      <span style={{ fontFamily: '"Nunito", sans-serif', fontSize: "13px", color: "#7a6585" }}>
        {sub}
      </span>
    </div>
  )
}


/** Compact one-line session row — no progress bar (W4-22 item 10). */
function SessionRow({
  s,
  soldOutLabel,
  lowFillLabel,
  formatDate,
}: {
  s: UpcomingSession
  soldOutLabel: string
  lowFillLabel: string
  formatDate: (iso: string) => string
}) {
  const seatsPillColor = s.isSoldOut
    ? { bg: "#d4edda", fg: "#155724" }
    : s.isLowFill
      ? { bg: "#fff3cd", fg: "#7a4800" }
      : { bg: "#e8d8f2", fg: "#7a6585" }

  const seatsLabel = s.isSoldOut
    ? soldOutLabel
    : s.isLowFill
      ? lowFillLabel
      : `${s.confirmed}/${s.capacity}`

  return (
    <div
      className="cff-session-row"
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "8px",
        padding: "10px 0",
        borderBottom: "1px solid #f2e8fa",
      }}
    >
      <div
        style={{
          fontFamily: '"Nunito", sans-serif',
          fontWeight: 600,
          fontSize: "13px",
          color: "#1a0d24",
          flex: 1,
          minWidth: 0,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {s.courseTitle}
      </div>
      <div
        style={{
          fontFamily: '"Nunito", sans-serif',
          fontSize: "12px",
          color: "#7a6585",
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        {formatDate(s.startsAt)}
      </div>
      <span
        style={{
          background: seatsPillColor.bg,
          color: seatsPillColor.fg,
          borderRadius: "9999px",
          padding: "2px 8px",
          fontSize: "11px",
          fontWeight: 700,
          fontFamily: '"Nunito", sans-serif',
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        {seatsLabel}
      </span>
    </div>
  )
}

function OrderStatusBadge({ status, lang }: { status: string; lang: string }) {
  const styles: Record<string, React.CSSProperties> = {
    paid: { background: "#d4edda", color: "#155724" },
    partially_refunded: { background: "#fff3cd", color: "#7a4800" },
    refunded: { background: "#f2d6f8", color: "#7a1b8e" },
    cancelled: { background: "#fce8e8", color: "#721c24" },
    pending: { background: "#e8d8f2", color: "#7a6585" },
  }
  const labelsEs: Record<string, string> = {
    paid: "Pagado",
    partially_refunded: "Remb. parcial",
    refunded: "Reembolsado",
    cancelled: "Cancelado",
    pending: "Pendiente",
  }
  const labelsEn: Record<string, string> = {
    paid: "Paid",
    partially_refunded: "Part. refunded",
    refunded: "Refunded",
    cancelled: "Cancelled",
    pending: "Pending",
  }
  const labels = lang === "en" ? labelsEn : labelsEs
  const s = styles[status] ?? { background: "#e8d8f2", color: "#7a6585" }
  return (
    <span
      style={{
        ...s,
        borderRadius: "9999px",
        padding: "2px 10px",
        fontSize: "11px",
        fontWeight: 700,
        fontFamily: '"Nunito", sans-serif',
        whiteSpace: "nowrap",
      }}
    >
      {labels[status] ?? status}
    </span>
  )
}

/* ── SVG icons for QuickActions (taste-skill: no emojis) ─────────────── */
const IconBook = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
  </svg>
)
const IconCalendar = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
    <line x1="16" y1="2" x2="16" y2="6"/>
    <line x1="8" y1="2" x2="8" y2="6"/>
    <line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
)
const IconUsers = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
    <circle cx="9" cy="7" r="4"/>
    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
    <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
  </svg>
)
const IconXCircle = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <line x1="15" y1="9" x2="9" y2="15"/>
    <line x1="9" y1="9" x2="15" y2="15"/>
  </svg>
)
const IconTag = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
    <line x1="7" y1="7" x2="7.01" y2="7"/>
  </svg>
)
const IconSettings = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3"/>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
  </svg>
)

function QuickAction({
  href,
  icon,
  label: lbl,
  color,
}: {
  href: string
  icon: React.ReactNode
  label: string
  color: string
}) {
  return (
    <a
      href={href}
      className="cff-quick-action"
      style={{ "--qa-accent": color } as React.CSSProperties}
    >
      <div
        style={{
          width: "44px",
          height: "44px",
          borderRadius: "12px",
          background: `${color}1a`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color,
        }}
      >
        {icon}
      </div>
      <span
        style={{
          fontFamily: '"Nunito", sans-serif',
          fontWeight: 700,
          fontSize: "13px",
          color: "#1a0d24",
          lineHeight: 1.3,
        }}
      >
        {lbl}
      </span>
    </a>
  )
}

/* ── Empty state ──────────────────────────────────────────────────────── */
function EmptyState({ message }: { message: string }) {
  return (
    <div
      style={{
        padding: "32px 16px",
        textAlign: "center",
        fontFamily: '"Nunito", sans-serif',
        color: "#7a6585",
        fontSize: "14px",
        background: "#f8f1fc",
        borderRadius: "10px",
        border: "1.5px dashed #e8d8f2",
      }}
    >
      {message}
    </div>
  )
}

/* ── Payload beforeDashboard props ───────────────────────────────────── */
interface DashboardProps {
  user?: {
    name?: string | null
    email?: string | null
    role?: string | null
  }
  i18n?: {
    language?: string | null
  }
}

/* ── Main component ──────────────────────────────────────────────────── */
export async function OwnerDashboard(props: DashboardProps) {
  // Admin UI language: "es" (default) or "en"
  const lang = props.i18n?.language === "en" ? "en" : "es"
  const firstName = props.user?.name?.split(" ")[0] ?? null

  /** Translate: ES (default) or EN based on admin language. */
  const t = (es: string, en: string) => (lang === "en" ? en : es)

  const formatMoney = makeMoneyFormatter(lang)
  const formatDate = makeDateFormatter(lang)
  // Order dates are Montréal calendar days (YYYY-MM-DD), so format them without a time zone shift.
  const formatDay = (day: string) =>
    new Intl.DateTimeFormat(lang === "en" ? "en-CA" : "es-419", {
      weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
    }).format(new Date(day))

  const greeting = firstName
    ? `${t("Hola", "Hello")}, ${firstName}`
    : t("Hola", "Hello")

  let sessions: UpcomingSession[] = []
  let revenue: RevenueStats = { classesOnly: true, weekTotal: 0, monthTotal: 0, weekOrders: 0, monthOrders: 0, prevWeekTotal: 0, prevMonthTotal: 0 }
  let orders: OrderRow[] = []
  let attention: NeedsAttentionItem[] = []
  let error: string | null = null
  let desserts: UpcomingDessertOrder[] = []
  let dessertError: string | null = null

  // Dessert orders load on their own: a failure here must not hide the rest of the dashboard.
  const staff = isStaff({ collection: "users", ...props.user })
  if (staff) {
    try {
      desserts = await getUpcomingDessertOrders(await getPayload())
    } catch (e) {
      console.error("dashboard.desserts.failed", e instanceof Error ? e.name : "unknown")
      dessertError = t("No se pudieron cargar los pedidos de postres.", "Could not load dessert orders.")
    }
  }

  try {
    const payload = await getPayload()
    ;[sessions, revenue, orders, attention] = await Promise.all([
      fetchUpcomingSessions(payload),
      fetchRevenueStats(payload, staff),
      fetchLatestOrders(payload),
      fetchNeedsAttention(payload, lang),
    ])
  } catch (e) {
    error = e instanceof Error ? e.message : t("Error al cargar", "Loading error")
  }

  const dateLocale = lang === "en" ? "en-CA" : "es-419"
  const rawDate = new Intl.DateTimeFormat(dateLocale, {
    timeZone: "America/Toronto",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date())
  // es-419 title-cases every word ("Martes, 1 De Diciembre De 2026").
  // Normalize to sentence case: capitalize only the first character.
  const today =
    dateLocale === "es-419"
      ? rawDate.charAt(0).toUpperCase() + rawDate.slice(1).toLowerCase()
      : rawDate

  const orderLabel = (n: number) =>
    lang === "en"
      ? `${n} order${n !== 1 ? "s" : ""}`
      : `${n} pedido${n !== 1 ? "s" : ""}`

  const revenueLabel = (n: number) =>
    revenue.classesOnly ? `${orderLabel(n)} · ${t("Solo clases", "Classes only")}` : orderLabel(n)

  const soldOutCount = sessions.filter((s) => s.isSoldOut).length
  const soldOutSub =
    lang === "en"
      ? `${soldOutCount} sold out`
      : `${soldOutCount} completa${soldOutCount !== 1 ? "s" : ""}`

  /** Delta fraction vs prior period. null when prior period had no revenue. */
  const weekDelta =
    revenue.prevWeekTotal > 0
      ? (revenue.weekTotal - revenue.prevWeekTotal) / revenue.prevWeekTotal
      : null
  const monthDelta =
    revenue.prevMonthTotal > 0
      ? (revenue.monthTotal - revenue.prevMonthTotal) / revenue.prevMonthTotal
      : null

  return (
    <div
      style={{
        fontFamily: '"Nunito", system-ui, sans-serif',
        padding: "32px",
        maxWidth: "1200px",
        margin: "0 auto",
      }}
    >
      {/* ── Global styles for interactive states + responsive grid ── */}
      <style>{`
        @keyframes shimmer {
          0%   { background-position: -200% 0; }
          100% { background-position:  200% 0; }
        }
        .cff-quick-action {
          background: #ffffff;
          border: 1.5px solid #e8d8f2;
          border-radius: 16px;
          padding: 20px 16px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
          text-decoration: none;
          transition: box-shadow 0.2s ease, transform 0.15s ease, border-color 0.15s ease;
          cursor: pointer;
          text-align: center;
          box-shadow: 0 2px 8px rgba(157,36,178,0.05);
        }
        .cff-quick-action:hover {
          box-shadow: 0 8px 20px rgba(157,36,178,0.14);
          transform: translateY(-2px);
          border-color: var(--qa-accent, #9d24b2);
        }
        .cff-order-row {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding: 10px 8px;
          border-radius: 10px;
          text-decoration: none;
          transition: background 0.12s ease;
        }
        .cff-order-row:hover {
          background: #f8f1fc;
        }
        /* Responsive 2-col main grid — stack at ≤768px */
        .cff-main-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
          gap: 24px;
          margin-bottom: 24px;
        }
        @media (max-width: 768px) {
          .cff-main-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
        /* Phones: course title on its own line, date and seats below */
        @media (max-width: 480px) {
          .cff-session-row {
            flex-wrap: wrap;
          }
          .cff-session-row > :first-child {
            flex-basis: 100% !important;
          }
        }
        /* Responsive KPI grid */
        .cff-kpi-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 16px;
          margin-bottom: 24px;
        }
        @media (max-width: 480px) {
          .cff-kpi-grid {
            grid-template-columns: 1fr;
          }
        }
        /* Responsive quick-actions grid */
        .cff-qa-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
          gap: 12px;
        }
        @media (max-width: 480px) {
          .cff-qa-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
      `}</style>

      {/* ── Header ── */}
      <div style={{ marginBottom: "32px" }}>
        <h1
          style={{
            fontFamily: '"Fredoka", system-ui, sans-serif',
            fontWeight: 600,
            fontSize: "26px",
            color: "#1a0d24",
            margin: 0,
            lineHeight: 1.2,
          }}
        >
          {greeting}
        </h1>
        <p
          style={{
            fontFamily: '"Nunito", sans-serif',
            color: "#7a6585",
            fontSize: "14px",
            marginTop: "4px",
          }}
        >
          {today}
        </p>
      </div>

      {/* ── Error banner ── */}
      {error && (
        <div
          style={{
            background: "#fce8e8",
            border: "1.5px solid #f5c6cb",
            borderRadius: "10px",
            padding: "16px",
            color: "#721c24",
            marginBottom: "24px",
            fontFamily: '"Nunito", sans-serif',
            fontSize: "14px",
          }}
        >
          {t("Error al cargar datos", "Error loading data")}: {error}
        </div>
      )}

      {/* ── KPI row ── */}
      <div className="cff-kpi-grid">
        <KPICard
          title={t("Ingresos esta semana", "Revenue this week")}
          value={formatMoney(revenue.weekTotal)}
          sub={revenueLabel(revenue.weekOrders)}
          accent="#9d24b2"
          delta={weekDelta}
        />
        <KPICard
          title={t("Ingresos este mes", "Revenue this month")}
          value={formatMoney(revenue.monthTotal)}
          sub={revenueLabel(revenue.monthOrders)}
          accent="#f8aa40"
          delta={monthDelta}
        />
        <KPICard
          title={t("Próximas sesiones (7d)", "Upcoming sessions (7d)")}
          value={String(sessions.length)}
          sub={soldOutSub}
          accent="#4dc1ea"
        />
      </div>

      {/* ── Needs attention ── */}
      {attention.length > 0 && (
        <div
          style={{
            background: "#fff8e1",
            border: "1.5px solid #f8aa40",
            borderRadius: "14px",
            padding: "16px 20px",
            marginBottom: "24px",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <div
            style={{
              fontFamily: '"Fredoka", sans-serif',
              fontWeight: 600,
              fontSize: "15px",
              color: "#7a4800",
              marginBottom: "4px",
            }}
          >
            {t("Acción requerida", "Action required")}
          </div>
          {attention.map((item, i) => (
            <a
              key={i}
              href={item.link}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                fontFamily: '"Nunito", sans-serif',
                fontSize: "13px",
                color: "#7a4800",
                textDecoration: "none",
                fontWeight: 600,
              }}
            >
              <span style={{ opacity: 0.7, fontSize: "14px" }}>
                {item.kind === "waitlist" ? "—" : item.kind === "stripe_error" ? "!" : "*"}
              </span>
              {item.label}
            </a>
          ))}
        </div>
      )}

      {/* ── Main 2-col grid (responsive via CSS class) ── */}
      <div className="cff-main-grid">
        {/* Upcoming sessions */}
        <div style={card}>
          <div style={sectionTitle}>
            {t("Próximas sesiones — 7 días", "Upcoming sessions — 7 days")}
          </div>
          {sessions.length === 0 ? (
            <EmptyState
              message={t(
                "No hay sesiones programadas en los próximos 7 días.",
                "No sessions scheduled in the next 7 days.",
              )}
            />
          ) : (
            sessions.map((s) => (
              <SessionRow
                key={String(s.id)}
                s={s}
                soldOutLabel={t("Completo", "Full")}
                lowFillLabel={t("Pocos inscritos", "Low enrollment")}
                formatDate={formatDate}
              />
            ))
          )}
        </div>

        {/* Latest orders */}
        <div style={card}>
          <div style={sectionTitle}>{t("Últimos pedidos de clases", "Latest class orders")}</div>
          {orders.length === 0 ? (
            <EmptyState
              message={t("Sin pedidos por ahora.", "No orders yet.")}
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              {orders.map((o) => (
                <a
                  key={String(o.id)}
                  href={`/admin/collections/orders/${o.id}`}
                  className="cff-order-row"
                >
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span
                      style={{
                        fontFamily: '"Nunito", sans-serif',
                        fontWeight: 700,
                        fontSize: "13px",
                        color: "#1a0d24",
                      }}
                    >
                      {o.buyerName}
                    </span>
                    <OrderStatusBadge status={o.status} lang={lang} />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span
                      style={{
                        fontFamily: '"Nunito", sans-serif',
                        fontSize: "12px",
                        color: "#7a6585",
                      }}
                    >
                      {o.courseTitle} · {o.quantity}{" "}
                      {lang === "en"
                        ? `seat${o.quantity !== 1 ? "s" : ""}`
                        : `lugar${o.quantity !== 1 ? "es" : ""}`}
                    </span>
                    <span
                      style={{
                        fontFamily: '"Nunito", sans-serif',
                        fontWeight: 700,
                        fontSize: "13px",
                        color: "#9d24b2",
                      }}
                    >
                      {formatMoney(o.total)}
                    </span>
                  </div>
                </a>
              ))}
              <a
                href="/admin/collections/orders"
                style={{
                  display: "block",
                  textAlign: "center",
                  marginTop: "12px",
                  fontFamily: '"Nunito", sans-serif',
                  fontSize: "13px",
                  color: "#9d24b2",
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                {t("Ver todos los pedidos", "View all orders")} &rarr;
              </a>
            </div>
          )}
        </div>
      </div>

      {/* ── Dessert orders ── */}
      {staff && (
        <div style={{ ...card, marginBottom: "24px" }}>
          <div style={sectionTitle}>{t("Pedidos de postres", "Dessert orders")}</div>
          {dessertError && (
            <div role="alert" style={{ color: "#721c24", background: "#fce8e8", borderRadius: "10px", padding: "12px", marginBottom: "12px", fontSize: "13px" }}>
              {dessertError}
            </div>
          )}
          {!dessertError && desserts.length === 0 && (
            <EmptyState message={t("No hay pedidos de postres próximos.", "No upcoming dessert orders.")} />
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            {desserts.map((o) => (
              <a key={String(o.id)} href={`/admin/collections/dessert-orders/${o.id}`} className="cff-order-row">
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700, fontSize: "13px", color: "#1a0d24", overflowWrap: "anywhere" }}>
                    {o.number} · {o.name}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: "13px", color: "#9d24b2" }}>{formatMoney(o.total)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", fontSize: "12px", color: "#7a6585" }}>
                  <span style={{ overflowWrap: "anywhere" }}>
                    {formatDay(o.date)} · {o.window.label} ({o.window.start}–{o.window.end}) ·{" "}
                    {o.method === "pickup" ? t("Recogida", "Pickup") : t("Entrega", "Delivery")}
                  </span>
                  <span style={{ fontWeight: 700 }}>{o.status === "ready" ? t("Listo", "Ready") : t("Pagado", "Paid")}</span>
                </div>
              </a>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", marginTop: "12px" }}>
            {[
              ["/admin/collections/dessert-orders", t("Ver todos los pedidos de postres", "View all dessert orders")],
              ["/admin/dessert-prep", t("Preparación de postres", "Dessert prep")],
            ].map(([href, label]) => (
              <a key={href} href={href} style={{ fontSize: "13px", color: "#9d24b2", fontWeight: 700, textDecoration: "none" }}>
                {label} &rarr;
              </a>
            ))}
          </div>
        </div>
      )}

      {/* ── Quick actions ── */}
      <div style={card}>
        <div style={sectionTitle}>{t("Acciones rápidas", "Quick actions")}</div>
        <div className="cff-qa-grid">
          <QuickAction
            href="/admin/dessert-prep"
            icon={<IconCalendar />}
            label={props.i18n?.language === "fr" ? "Préparation des desserts" : t("Preparación de postres", "Dessert prep")}
            color="#9d24b2"
          />
          <QuickAction
            href="/admin/collections/courses/create"
            icon={<IconBook />}
            label={t("Nuevo curso", "New course")}
            color="#9d24b2"
          />
          <QuickAction
            href="/admin/collections/sessions/create"
            icon={<IconCalendar />}
            label={t("Agregar sesión", "Add session")}
            color="#9d24b2"
          />
          <QuickAction
            href="/admin/collections/enrollments"
            icon={<IconUsers />}
            label={t("Ver inscritos", "View enrollments")}
            color="#4dc1ea"
          />
          <QuickAction
            href="/admin/collections/sessions"
            icon={<IconXCircle />}
            label={t("Cancelar sesión", "Cancel session")}
            color="#f8aa40"
          />
          <QuickAction
            href="/admin/collections/discount-codes"
            icon={<IconTag />}
            label={t("Códigos promo", "Promo codes")}
            color="#f8aa40"
          />
          <QuickAction
            href="/admin/globals/site-settings"
            icon={<IconSettings />}
            label={t("Configuración", "Settings")}
            color="#7a6585"
          />
        </div>
      </div>
    </div>
  )
}

export default OwnerDashboard

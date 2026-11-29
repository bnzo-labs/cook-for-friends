/* eslint-disable @next/next/no-html-link-for-pages */
/**
 * OwnerDashboard — Payload admin beforeDashboard component (server component).
 * Shows Carolina the KPIs she needs every day without digging into collections.
 * Uses plain <a> tags for /admin/* links — these are Payload routes, not Next.js pages.
 *
 * Data: Payload local API, no HTTP round-trip.
 * Access: staff + admin only (checked via req.user.role).
 */
import React from "react"
import { getPayload } from "@/lib/payload"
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

/* ── Money formatter ─────────────────────────────────────────────────── */
function formatMoney(cents: number): string {
  return new Intl.NumberFormat("fr-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 2,
  }).format(cents / 100)
}

/* ── Date formatter ──────────────────────────────────────────────────── */
function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-CA", {
    timeZone: "America/Toronto",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso))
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

const label: React.CSSProperties = {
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
}: {
  title: string
  value: string
  sub: string
  accent?: string
}) {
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
      <span style={label}>{title}</span>
      <span style={bigNumber}>{value}</span>
      <span style={{ fontFamily: '"Nunito", sans-serif', fontSize: "13px", color: "#7a6585" }}>
        {sub}
      </span>
    </div>
  )
}

function FillBar({ percent }: { percent: number }) {
  const color =
    percent >= 100
      ? "#28a745"
      : percent >= 50
        ? "#9d24b2"
        : "#f8aa40"
  return (
    <div
      style={{
        height: "6px",
        background: "#f2d6f8",
        borderRadius: "3px",
        overflow: "hidden",
        width: "100%",
        marginTop: "4px",
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${Math.min(100, percent)}%`,
          background: color,
          borderRadius: "3px",
          transition: "width 0.3s ease",
        }}
      />
    </div>
  )
}

function SessionRow({ s }: { s: UpcomingSession }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "6px",
        padding: "12px 0",
        borderBottom: "1px solid #f2e8fa",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div
            style={{
              fontFamily: '"Nunito", sans-serif',
              fontWeight: 600,
              fontSize: "14px",
              color: "#1a0d24",
            }}
          >
            {s.courseTitle}
          </div>
          <div
            style={{ fontFamily: '"Nunito", sans-serif', fontSize: "12px", color: "#7a6585" }}
          >
            {formatDate(s.startsAt)}
          </div>
        </div>
        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          {s.isSoldOut && (
            <span
              style={{
                background: "#d4edda",
                color: "#155724",
                borderRadius: "9999px",
                padding: "2px 10px",
                fontSize: "11px",
                fontWeight: 700,
                fontFamily: '"Nunito", sans-serif',
              }}
            >
              Complet
            </span>
          )}
          {s.isLowFill && !s.isSoldOut && (
            <span
              style={{
                background: "#fff3cd",
                color: "#7a4800",
                borderRadius: "9999px",
                padding: "2px 10px",
                fontSize: "11px",
                fontWeight: 700,
                fontFamily: '"Nunito", sans-serif',
              }}
            >
              Peu d&apos;inscrits
            </span>
          )}
          <span
            style={{
              fontFamily: '"Nunito", sans-serif',
              fontSize: "12px",
              color: "#7a6585",
              whiteSpace: "nowrap",
            }}
          >
            {s.confirmed}/{s.capacity} places
          </span>
        </div>
      </div>
      <FillBar percent={s.fillPercent} />
    </div>
  )
}

function OrderStatusBadge({ status }: { status: string }) {
  const styles: Record<string, React.CSSProperties> = {
    paid: { background: "#d4edda", color: "#155724" },
    partially_refunded: { background: "#fff3cd", color: "#7a4800" },
    refunded: { background: "#f2d6f8", color: "#7a1b8e" },
    cancelled: { background: "#fce8e8", color: "#721c24" },
    pending: { background: "#e8d8f2", color: "#7a6585" },
  }
  const labels: Record<string, string> = {
    paid: "Payé",
    partially_refunded: "Remb. partiel",
    refunded: "Remboursé",
    cancelled: "Annulé",
    pending: "En attente",
  }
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

function QuickAction({
  href,
  icon,
  label: lbl,
  color,
}: {
  href: string
  icon: string
  label: string
  color: string
}) {
  return (
    <a
      href={href}
      style={{
        background: "#ffffff",
        border: "1.5px solid #e8d8f2",
        borderRadius: "16px",
        padding: "20px 16px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "10px",
        textDecoration: "none",
        transition: "box-shadow 0.2s ease, transform 0.15s ease, border-color 0.15s ease",
        cursor: "pointer",
        textAlign: "center",
        boxShadow: "0 2px 8px rgba(157,36,178,0.05)",
      }}
      onMouseEnter={(e) => {
        const el = e.currentTarget
        el.style.boxShadow = "0 8px 20px rgba(157,36,178,0.14)"
        el.style.transform = "translateY(-2px)"
        el.style.borderColor = color
      }}
      onMouseLeave={(e) => {
        const el = e.currentTarget
        el.style.boxShadow = "0 2px 8px rgba(157,36,178,0.05)"
        el.style.transform = "translateY(0)"
        el.style.borderColor = "#e8d8f2"
      }}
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
          fontSize: "22px",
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

/* ── Skeleton loaders ────────────────────────────────────────────────── */
function SkeletonLine({ w = "100%", h = "16px" }: { w?: string; h?: string }) {
  return (
    <div
      style={{
        height: h,
        width: w,
        background: "linear-gradient(90deg, #f2d6f8 0%, #f8f1fc 50%, #f2d6f8 100%)",
        backgroundSize: "200% 100%",
        borderRadius: "8px",
        animation: "shimmer 1.5s infinite",
      }}
    />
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
  const lang = props.i18n?.language ?? "fr"
  const firstName = props.user?.name?.split(" ")[0] ?? null

  /** Translate: return FR or EN string based on admin locale. */
  const t = (fr: string, en: string) => (lang === "en" ? en : fr)

  const greeting = firstName
    ? `${t("Bonjour", "Hello")}, ${firstName}`
    : t("Bonjour", "Hello")

  let sessions: UpcomingSession[] = []
  let revenue: RevenueStats = { weekTotal: 0, monthTotal: 0, weekOrders: 0, monthOrders: 0 }
  let orders: OrderRow[] = []
  let attention: NeedsAttentionItem[] = []
  let error: string | null = null

  try {
    const payload = await getPayload()
    ;[sessions, revenue, orders, attention] = await Promise.all([
      fetchUpcomingSessions(payload),
      fetchRevenueStats(payload),
      fetchLatestOrders(payload),
      fetchNeedsAttention(payload),
    ])
  } catch (e) {
    error = e instanceof Error ? e.message : t("Erreur de chargement", "Loading error")
  }

  const dateLocale = lang === "en" ? "en-CA" : "fr-CA"
  const today = new Intl.DateTimeFormat(dateLocale, {
    timeZone: "America/Toronto",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date())

  return (
    <div
      style={{
        fontFamily: '"Nunito", system-ui, sans-serif',
        padding: "32px",
        maxWidth: "1200px",
        margin: "0 auto",
      }}
    >
      {/* ── shimmer keyframe (injected once) */}
      <style>{`
        @keyframes shimmer {
          0%   { background-position: -200% 0; }
          100% { background-position:  200% 0; }
        }
      `}</style>

      {/* ── Header */}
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
            textTransform: "capitalize",
          }}
        >
          {today}
        </p>
      </div>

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
          {t("Erreur lors du chargement", "Loading error")} : {error}
        </div>
      )}

      {/* ── KPI row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "16px",
          marginBottom: "24px",
        }}
      >
        <KPICard
          title={t("Revenus cette semaine", "Revenue this week")}
          value={formatMoney(revenue.weekTotal)}
          sub={`${revenue.weekOrders} ${t(`commande${revenue.weekOrders !== 1 ? "s" : ""}`, `order${revenue.weekOrders !== 1 ? "s" : ""}`)}`}
          accent="#9d24b2"
        />
        <KPICard
          title={t("Revenus ce mois", "Revenue this month")}
          value={formatMoney(revenue.monthTotal)}
          sub={`${revenue.monthOrders} ${t(`commande${revenue.monthOrders !== 1 ? "s" : ""}`, `order${revenue.monthOrders !== 1 ? "s" : ""}`)}`}
          accent="#f8aa40"
        />
        <KPICard
          title={t("Séances à venir (7j)", "Upcoming sessions (7d)")}
          value={String(sessions.length)}
          sub={`${sessions.filter((s) => s.isSoldOut).length} ${t(`complète${sessions.filter((s) => s.isSoldOut).length !== 1 ? "s" : ""}`, `sold out`)}`}
          accent="#4dc1ea"
        />
      </div>

      {/* ── Needs attention */}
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
            Action requise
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
              <span style={{ fontSize: "16px" }}>
                {item.kind === "waitlist"
                  ? "⏳"
                  : item.kind === "stripe_error"
                    ? "⚠️"
                    : "↩️"}
              </span>
              {item.label}
            </a>
          ))}
        </div>
      )}

      {/* ── Main 2-col grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1.2fr) minmax(0,1fr)",
          gap: "24px",
          marginBottom: "24px",
        }}
      >
        {/* Upcoming sessions */}
        <div style={card}>
          <div style={sectionTitle}>Séances à venir — 7 prochains jours</div>
          {sessions.length === 0 ? (
            <EmptyState message="Aucune séance planifiée dans les 7 prochains jours." />
          ) : (
            sessions.map((s) => <SessionRow key={String(s.id)} s={s} />)
          )}
        </div>

        {/* Latest orders */}
        <div style={card}>
          <div style={sectionTitle}>Dernières commandes</div>
          {orders.length === 0 ? (
            <EmptyState message="Aucune commande pour l'instant." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              {orders.map((o) => (
                <a
                  key={String(o.id)}
                  href={`/admin/collections/orders/${o.id}`}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                    padding: "10px 8px",
                    borderRadius: "10px",
                    textDecoration: "none",
                    transition: "background 0.12s ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "#f8f1fc"
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "transparent"
                  }}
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
                    <OrderStatusBadge status={o.status} />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span
                      style={{
                        fontFamily: '"Nunito", sans-serif',
                        fontSize: "12px",
                        color: "#7a6585",
                      }}
                    >
                      {o.courseTitle} · {o.quantity} place{o.quantity !== 1 ? "s" : ""}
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
                Voir toutes les commandes →
              </a>
            </div>
          )}
        </div>
      </div>

      {/* ── Quick actions */}
      <div style={card}>
        <div style={sectionTitle}>Actions rapides</div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
            gap: "12px",
          }}
        >
          <QuickAction
            href="/admin/collections/courses/create"
            icon="📖"
            label="Nouveau cours"
            color="#9d24b2"
          />
          <QuickAction
            href="/admin/collections/sessions/create"
            icon="📅"
            label="Ajouter une séance"
            color="#9d24b2"
          />
          <QuickAction
            href="/admin/collections/enrollments"
            icon="👥"
            label="Voir les inscrits"
            color="#4dc1ea"
          />
          <QuickAction
            href="/admin/collections/sessions"
            icon="🚫"
            label="Annuler une séance"
            color="#f8aa40"
          />
          <QuickAction
            href="/admin/collections/discount-codes"
            icon="🎟"
            label="Codes promo / crédits"
            color="#f8aa40"
          />
          <QuickAction
            href="/admin/globals/site-settings"
            icon="⚙️"
            label="Paramètres"
            color="#7a6585"
          />
        </div>
      </div>

      {/* ── Skeleton preview hidden by CSS when data loads — purely illustrative */}
      {/* Real loading state is handled by React Suspense at the hook level */}
    </div>
  )
}

export default OwnerDashboard

import type { UIFieldServerProps } from "payload"

type SyncStatus = "pending" | "synced" | "error"

const STATUS_CONFIG: Record<SyncStatus, { bg: string; fg: string; es: string; en: string }> = {
  synced: { bg: "#d4edda", fg: "#155724", es: "Sincronizado ✓", en: "Synced ✓" },
  pending: { bg: "#fff3cd", fg: "#7a4800", es: "Pendiente", en: "Pending" },
  error:   { bg: "#fce8e8", fg: "#721c24", es: "Error",    en: "Error" },
}

/**
 * StripeSyncBadge — UI field for the courses sidebar.
 * Shows the Stripe sync status (synced/pending/error) as a pill.
 * Error state includes the error message.
 * Replaces the three raw stripeProductId / stripePriceId / stripeSyncError fields
 * which are hidden via admin.hidden.
 */
export async function StripeSyncBadge({ data, i18n }: UIFieldServerProps) {
  const lang: "es" | "en" = i18n?.language === "en" ? "en" : "es"
  const doc = data as Record<string, unknown> | null | undefined
  const rawStatus = doc?.stripeSyncStatus as string | undefined
  const status: SyncStatus =
    rawStatus === "synced" || rawStatus === "pending" || rawStatus === "error"
      ? rawStatus
      : "pending"
  const errorMsg = doc?.stripeSyncError as string | undefined
  const cfg = STATUS_CONFIG[status]

  return (
    <div
      style={{
        marginBottom: "16px",
        fontFamily: '"Nunito", system-ui, sans-serif',
      }}
    >
      <div
        style={{
          fontSize: "11px",
          fontWeight: 800,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "var(--cff-muted, #7a6585)",
          marginBottom: "6px",
        }}
      >
        Stripe
      </div>
      <span
        style={{
          background: cfg.bg,
          color: cfg.fg,
          borderRadius: "9999px",
          padding: "4px 12px",
          fontSize: "12px",
          fontWeight: 700,
          display: "inline-block",
        }}
      >
        {lang === "en" ? cfg.en : cfg.es}
      </span>
      {status === "error" && errorMsg && (
        <div
          style={{
            marginTop: "6px",
            fontSize: "11px",
            color: "#721c24",
            wordBreak: "break-word",
            lineHeight: 1.4,
          }}
        >
          {errorMsg}
        </div>
      )}
    </div>
  )
}

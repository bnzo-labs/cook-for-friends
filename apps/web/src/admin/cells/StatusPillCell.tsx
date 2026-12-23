import type { DefaultServerCellComponentProps } from "payload"

type StatusConfig = { bg: string; fg: string; es: string; en: string }

/** All known status values across courses / sessions / orders */
const STATUS_MAP: Record<string, StatusConfig> = {
  /* courses */
  draft:      { bg: "#f2e8f7", fg: "#7a1b8e", es: "Borrador",    en: "Draft"      },
  published:  { bg: "#d4edda", fg: "#155724", es: "Publicado",   en: "Published"  },
  archived:   { bg: "#e8e8e8", fg: "#555555", es: "Archivado",   en: "Archived"   },
  /* sessions */
  scheduled:  { bg: "#dbeafe", fg: "#1e40af", es: "Programada",  en: "Scheduled"  },
  cancelled:  { bg: "#fce8e8", fg: "#721c24", es: "Cancelada",   en: "Cancelled"  },
  completed:  { bg: "#d4edda", fg: "#155724", es: "Completada",  en: "Completed"  },
  /* orders */
  pending:    { bg: "#fff3cd", fg: "#7a4800", es: "Pendiente",   en: "Pending"    },
  paid:       { bg: "#d4edda", fg: "#155724", es: "Pagado",      en: "Paid"       },
  refunded:   { bg: "#f2d6f8", fg: "#7a1b8e", es: "Reembolsado", en: "Refunded"   },
  partially_refunded: {
    bg: "#fff3cd", fg: "#7a4800",
    es: "Remb. parcial", en: "Part. refunded",
  },
}

/**
 * StatusPillCell — colored pill for status columns in list views.
 * Shared across courses, sessions, and orders collections.
 */
export function StatusPillCell({ cellData, i18n }: DefaultServerCellComponentProps) {
  const value = typeof cellData === "string" ? cellData : ""
  const cfg: StatusConfig = STATUS_MAP[value] ?? {
    bg: "#e8e8e8", fg: "#555555", es: value, en: value,
  }

  return (
    <span
      style={{
        display: "inline-block",
        background: cfg.bg,
        color: cfg.fg,
        borderRadius: "9999px",
        padding: "3px 10px",
        fontSize: "11px",
        fontWeight: 700,
        fontFamily: '"Nunito", system-ui, sans-serif',
        whiteSpace: "nowrap",
        letterSpacing: "0.01em",
      }}
    >
      {i18n.language === "en" ? cfg.en : cfg.es}
    </span>
  )
}

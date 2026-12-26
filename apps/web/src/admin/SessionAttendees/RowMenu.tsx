"use client"

import { useRef, useState } from "react"

import { CancelSeatControl } from "../CancelSeat/CancelSeatControl"

type Props = {
  enrollmentId: number | string
  name: string
  lang: "es" | "en"
  cancelLabel: string
}

export function RowMenu({ enrollmentId, name, lang, cancelLabel }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block" }}>
      <button
        type="button"
        aria-label={lang === "es" ? "Más acciones" : "More actions"}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onBlur={(e) => {
          if (!ref.current?.contains(e.relatedTarget as Node | null)) setOpen(false)
        }}
        style={{
          background: "none",
          border: "1px solid transparent",
          borderRadius: 6,
          cursor: "pointer",
          padding: "4px 8px",
          fontSize: 16,
          color: "var(--cff-muted)",
          lineHeight: 1,
          transition: "border-color 0.1s",
        }}
      >
        ···
      </button>
      {open && (
        <div
          role="menu"
          className="cff-row-menu"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 4px)",
            background: "var(--theme-bg)",
            border: "1px solid var(--theme-elevation-200)",
            borderRadius: 8,
            boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
            zIndex: 100,
            minWidth: 160,
            overflow: "hidden",
          }}
        >
          <div role="menuitem" style={{ padding: "2px 4px" }}>
            <CancelSeatControl
              enrollmentId={enrollmentId}
              lang={lang}
              name={name}
            />
          </div>
        </div>
      )}
    </div>
  )
}

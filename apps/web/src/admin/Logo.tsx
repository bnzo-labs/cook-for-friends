import React from "react"

/**
 * CFF Logo — shown in Payload admin sidebar header.
 * Uses the lineal logo PNG from public/brand/.
 */
export function Logo() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "4px 0",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/logo-cff-lineal.png"
        alt="Cook for Friends"
        width={48}
        height={48}
        style={{ objectFit: "contain" }}
      />
      <span
        style={{
          fontFamily: '"Fredoka", system-ui, sans-serif',
          fontWeight: 600,
          fontSize: "19px",
          color: "var(--cff-purple, #9d24b2)",
          letterSpacing: "-0.01em",
          lineHeight: 1.1,
        }}
      >
        Cook for Friends
        <span
          style={{
            display: "block",
            fontFamily: '"Nunito", system-ui, sans-serif',
            fontWeight: 700,
            fontSize: "10px",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: "var(--cff-muted, #7a6585)",
            marginTop: "1px",
          }}
        >
          Panel de gestión
        </span>
      </span>
    </div>
  )
}

export default Logo

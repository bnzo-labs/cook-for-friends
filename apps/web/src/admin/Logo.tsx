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
        width={36}
        height={36}
        style={{ objectFit: "contain" }}
      />
      <span
        style={{
          fontFamily: '"Fredoka", system-ui, sans-serif',
          fontWeight: 600,
          fontSize: "17px",
          color: "#9d24b2",
          letterSpacing: "-0.01em",
          lineHeight: 1,
        }}
      >
        Cook for Friends
      </span>
    </div>
  )
}

export default Logo

import React from "react"

/**
 * CFF Icon — small version shown in browser tab / collapsed nav.
 */
export function Icon() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/logo-cff-lineal.png"
      alt="CFF"
      width={32}
      height={32}
      style={{ objectFit: "contain" }}
    />
  )
}

export default Icon

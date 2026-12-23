import localFont from "next/font/local"

/**
 * Self-hosted brand fonts (W4-17 brand application): no network font fetch at build or runtime.
 * CFF brand: Fredoka (display, 300–700 variable) + Nunito (body, 200–900 variable).
 * The Latin files include French accents and both œ and Œ.
 * Licenses: Fredoka and Nunito are SIL OFL 1.1.
 * Files: src/styles/fonts-files/ (from Google Fonts v17/v32, downloaded 2026-11-29).
 */
export const fontDisplay = localFont({
  src: [
    {
      path: "./fonts-files/fredoka-latin-var.woff2",
      weight: "300 700",
      style: "normal",
    },
  ],
  display: "swap",
  adjustFontFallback: "Arial",
  fallback: ["system-ui", "sans-serif"],
  variable: "--font-fredoka",
})

export const fontBody = localFont({
  src: [
    {
      path: "./fonts-files/nunito-latin-var.woff2",
      weight: "200 900",
      style: "normal",
    },
  ],
  display: "swap",
  adjustFontFallback: "Arial",
  fallback: ["system-ui", "sans-serif"],
  variable: "--font-nunito",
})

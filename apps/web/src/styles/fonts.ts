import localFont from "next/font/local"

/**
 * Self-hosted brand font: no network font fetch at build or runtime.
 * Public site and student portal use Jost, weights 400 and 500 (one variable file).
 * The Latin file includes French accents and both œ and Œ.
 * License: SIL OFL 1.1, see src/styles/fonts-files/OFL-Jost.txt.
 */
export const fontJost = localFont({
  src: [
    {
      path: "./fonts-files/jost-latin-var.woff2",
      weight: "400 500",
      style: "normal",
    },
  ],
  display: "swap",
  adjustFontFallback: "Arial",
  fallback: ["Century Gothic", "Avenir Next", "system-ui", "sans-serif"],
  variable: "--font-jost",
})

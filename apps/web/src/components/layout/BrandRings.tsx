import { cn } from "@/lib/utils"

/**
 * The three rings of the round CFF badge (sky, gold, purple). The one brand motif of
 * the portal: the certificate, and the stand-in when a course has no photo.
 * Decorative: position and crop it from the parent.
 */
export function BrandRings({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" strokeWidth={2.2} aria-hidden="true" className={cn("pointer-events-none", className)}>
      <circle cx="50" cy="50" r="48.5" className="stroke-ring-outer" />
      <circle cx="50" cy="50" r="44.5" className="stroke-ring-middle" />
      <circle cx="50" cy="50" r="40.5" className="stroke-ring-inner" />
    </svg>
  )
}

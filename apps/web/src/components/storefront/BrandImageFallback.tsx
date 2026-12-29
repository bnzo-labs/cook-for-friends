import Image from "next/image"
import { cn } from "@/lib/utils"

/**
 * Placeholder for a missing hero/product photo: the Cook for Friends mark centred. Fills its positioned parent,
 * so aspect ratio and overlays of the host box are untouched. Decorative (`aria-hidden`).
 * `tone="paper"` is the class list's: a plain white field with the mark at full strength, so a course
 * without a photo looks finished beside the ones that have one.
 */
export function BrandImageFallback({
  className,
  priority = false,
  tone = "tint",
}: {
  className?: string
  priority?: boolean
  tone?: "tint" | "paper"
}) {
  return (
    <div
      aria-hidden="true"
      data-image-fallback
      className={cn(
        "absolute inset-0 flex items-center justify-center",
        tone === "paper" ? "bg-surface" : "bg-primary-light/15",
        className,
      )}
    >
      <Image
        src="/brand/logo-horizontal-color.png"
        alt=""
        priority={priority}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        width={128}
        height={56}
        className={cn(
          "h-auto object-contain",
          tone === "paper" ? "w-2/5 min-w-24 max-w-40" : "w-1/3 min-w-20 max-w-32 opacity-60",
        )}
      />
    </div>
  )
}

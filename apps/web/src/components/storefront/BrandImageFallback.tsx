import Image from "next/image"
import { cn } from "@/lib/utils"

/**
 * Placeholder for a missing hero/product photo: brand-tinted surface with the
 * Cook for Friends mark centred. Fills its positioned parent, so aspect ratio
 * and overlays of the host box are untouched. Decorative (`aria-hidden`).
 */
export function BrandImageFallback({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-image-fallback
      className={cn(
        "absolute inset-0 flex items-center justify-center bg-primary-light/15",
        className,
      )}
    >
      <Image
        src="/brand/logo-horizontal-color.png"
        alt=""
        width={640}
        height={280}
        className="h-auto w-1/3 min-w-20 max-w-32 object-contain opacity-60"
      />
    </div>
  )
}

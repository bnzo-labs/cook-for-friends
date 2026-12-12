import Image from "next/image"
import { cn } from "@/lib/utils"
import { Link } from "@/i18n/navigation"

interface LogoProps {
  /** Accessible name of the link (localized). */
  label: string
  className?: string
}

/** Horizontal CFF logo. It already carries the wordmark, so no text sits beside it. */
export function Logo({ label, className }: LogoProps) {
  return (
    <Link href="/" aria-label={label} className={cn("inline-flex shrink-0 items-center rounded-sm", className)}>
      <Image
        src="/brand/logo-horizontal-color.png"
        alt=""
        width={640}
        height={280}
        sizes="140px"
        className="h-11 w-auto md:h-14"
        priority
      />
    </Link>
  )
}

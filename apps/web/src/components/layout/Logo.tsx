import Image from "next/image"
import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"

interface LogoProps {
  /** Accessible name of the link (localized). */
  label: string
  /** Visible wordmark text. */
  name: string
  className?: string
}

/** CFF logo — lineal mark + Fredoka wordmark (W4-17 brand). */
export function Logo({ label, name, className }: LogoProps) {
  return (
    <Link
      href="/"
      aria-label={label}
      className={cn(
        "group inline-flex items-center gap-2.5 whitespace-nowrap rounded-sm",
        className,
      )}
    >
      <Image
        src="/brand/logo-cff-lineal.png"
        alt=""
        aria-hidden="true"
        width={36}
        height={36}
        className="size-8 sm:size-9 object-contain transition-transform duration-(--duration-normal) ease-out group-hover:scale-110"
        priority
      />
      <span
        aria-hidden="true"
        className="font-display text-lg sm:text-xl font-semibold tracking-tight text-fg"
      >
        {name}
      </span>
    </Link>
  )
}

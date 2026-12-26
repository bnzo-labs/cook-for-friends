"use client"

import { useTranslations } from "next-intl"
import { ShoppingBagOpen } from "@phosphor-icons/react/dist/ssr"
import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import { cartCount } from "./cart"
import { useDessertCart } from "./cart-store"

/**
 * Link to the dessert cart with the number of items. The link and the badge slot are in the
 * server HTML, so the count appearing after load changes no size and moves nothing.
 */
export function CartLink({ className }: { className?: string }) {
  const t = useTranslations("storefront.desserts")
  const count = cartCount(useDessertCart())
  return (
    <Link
      href="/desserts/cart"
      aria-label={count === 0 ? t("cart_link") : t(count === 1 ? "cart_link_one" : "cart_link_other", { count })}
      data-dessert-cart-link
      className={cn(
        "inline-flex h-11 items-center gap-2 rounded-control px-3 font-medium text-fg",
        "transition-colors duration-(--duration-fast) hover:bg-surface-muted",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        className,
      )}
    >
      <ShoppingBagOpen aria-hidden="true" className="size-5" />
      <span>{t("cart_link")}</span>
      <span
        aria-hidden="true"
        data-dessert-cart-count={count}
        className={cn(
          "inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs tabular-nums text-primary-fg",
          count === 0 && "invisible",
        )}
      >
        {count > 99 ? "99+" : count}
      </span>
    </Link>
  )
}

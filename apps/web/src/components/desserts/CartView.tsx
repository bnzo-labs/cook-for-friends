"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { Minus, Plus } from "@phosphor-icons/react/dist/ssr"
import { Button, buttonVariants } from "@/components/ui/button"
import { BrandImageFallback } from "@/components/storefront/BrandImageFallback"
import { Link } from "@/i18n/navigation"
import { formatMoney } from "@/lib/storefront/format"
import type { Locale } from "@/i18n/locales"
import type { LatestOrderState } from "@/modules/desserts"
import { cn } from "@/lib/utils"
import {
  MAX_QUANTITY,
  itemName,
  refreshNames,
  removeFromCart,
  resolveCart,
  setQuantity,
  lineKey,
  type CatalogueItem,
} from "./cart"
import { CartCheckout } from "./CartCheckout"
import type { CheckoutSchedule } from "./checkout-form"
import { useDessertCart, writeCart } from "./cart-store"

export interface CartViewProps {
  chargeTaxes: boolean
  locale: Locale
  /** Every variant on sale right now, from the server. */
  catalogue: readonly CatalogueItem[]
  orderingOpen: boolean
  /** Earliest dates, already formatted for the language. A method with no date is left out. */
  earliest: { pickup: string | null; delivery: string | null }
  /** Dates, windows and fees for the checkout form. Null while ordering is closed. */
  schedule: CheckoutSchedule | null
  /** State of the newest order of this browser's cart cookie. */
  latest: LatestOrderState
}

const noop = () => () => {}
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false)

export function CartView({ chargeTaxes, locale, catalogue, orderingOpen, earliest, schedule, latest }: CartViewProps) {
  const t = useTranslations("storefront.desserts")
  const hydrated = useHydrated()
  const cart = useDessertCart()
  const map = useMemo(() => new Map(catalogue.map((i) => [lineKey(i.dessertId, i.variantId), i] as const)), [catalogue])
  const state = useMemo(() => resolveCart(cart, map, orderingOpen), [cart, map, orderingOpen])
  const [status, setStatus] = useState("")
  const headingRef = useRef<HTMLHeadingElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  // Where focus goes once a removed line is gone: the line's key, or null for the heading.
  const focusNext = useRef<{ key: string | null } | null>(null)

  // Keep the stored name in the current language (the language may have changed).
  useEffect(() => {
    if (!hydrated) return
    const renamed = refreshNames(cart, map)
    if (renamed !== cart) writeCart(renamed)
  }, [hydrated, cart, map])

  useEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    const button = target.key
      ? [...(listRef.current?.querySelectorAll<HTMLElement>("[data-remove]") ?? [])].find(
          (el) => el.dataset.remove === target.key,
        )
      : null
    ;(button ?? headingRef.current)?.focus()
  }, [cart])

  const nameOf = (key: string) => {
    const item = map.get(key)
    return item ? itemName(item) : (cart.find((l) => lineKey(l.dessertId, l.variantId) === key)?.name ?? "")
  }

  function change(key: string, quantity: number) {
    const name = nameOf(key)
    if (quantity > MAX_QUANTITY) {
      setStatus(t("qty_max", { name, max: MAX_QUANTITY }))
      return
    }
    if (quantity < 1) return
    writeCart(setQuantity(cart, key, quantity))
    setStatus(t("qty_changed", { name, quantity }))
  }

  function remove(key: string) {
    const keys = cart.map((l) => lineKey(l.dessertId, l.variantId))
    const index = keys.indexOf(key)
    const neighbour = keys[index + 1] ?? keys[index - 1] ?? null
    focusNext.current = { key: neighbour }
    setStatus(t("removed", { name: nameOf(key) }))
    writeCart(removeFromCart(cart, key))
  }

  const headingId = "dessert-cart-heading"
  const heading = (
    <h1
      id={headingId}
      ref={headingRef}
      tabIndex={-1}
      className="font-display text-(length:--text-2xl) font-semibold leading-(--leading-tight) text-fg outline-none sm:text-hero"
    >
      {t("cart_heading")}
    </h1>
  )
  const live = (
    <p role="status" aria-live="polite" data-cart-status className="sr-only">
      {status}
    </p>
  )

  if (!hydrated) {
    return (
      <div className="flex min-h-64 flex-col gap-6" aria-busy="true">
        {heading}
      </div>
    )
  }

  if (cart.length === 0) {
    return (
      <div className="flex flex-col items-start gap-5" data-cart-empty>
        {heading}
        <h2 className="font-display text-xl font-semibold text-fg">{t("cart_empty_title")}</h2>
        <p className="text-fg-muted">{t("cart_empty_body")}</p>
        <Link href="/desserts" className={buttonVariants({ variant: "primary", size: "lg" })}>
          {t("browse")}
        </Link>
        {live}
      </div>
    )
  }

  const rowOf = new Map([...state.valid.map((v) => [v.key, v] as const)])
  const money = (cents: number) => formatMoney(cents, locale)

  return (
    <div className="flex flex-col gap-8">
      {heading}
      {live}
      {!orderingOpen ? (
        <p data-cart-closed className="rounded-card border border-border bg-surface-muted p-4 text-fg">
          {t("cart_closed")}
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
        <ul ref={listRef} aria-label={t("cart_lines_label")} className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
          {cart.map((line) => {
            const key = lineKey(line.dessertId, line.variantId)
            const row = rowOf.get(key)
            const name = row ? itemName(row.item) : line.name
            return (
              <li
                key={key}
                data-cart-line={key}
                data-unavailable={row ? undefined : true}
                className={cn(
                  "flex flex-col gap-4 rounded-card border bg-surface p-4 shadow-card sm:flex-row sm:items-center",
                  row ? "border-border" : "border-danger",
                )}
              >
                <div className="relative size-20 shrink-0 overflow-hidden rounded-control bg-surface-muted">
                  {row?.item.imageUrl ? (
                    <Image src={row.item.imageUrl} alt="" fill sizes="80px" className="object-cover" />
                  ) : (
                    <BrandImageFallback />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="break-words font-display text-lg font-semibold leading-tight text-fg">
                    {row ? (
                      <Link href={{ pathname: "/desserts/[slug]", params: { slug: row.item.slug } }} className="underline-offset-4 hover:underline">
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                  </p>
                  {row ? (
                    <p className="text-sm text-fg-muted">{t("unit_price", { price: money(row.item.price) })}</p>
                  ) : (
                    <p className="text-sm font-medium text-danger" data-unavailable-note>
                      <span className="mr-2 rounded-full bg-danger/10 px-2 py-0.5 text-xs">{t("unavailable_badge")}</span>
                      {t("unavailable_line", { name })}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                  {row ? (
                    <div role="group" aria-label={t("qty_label", { name })} className="inline-flex items-center rounded-control border border-border">
                      <button
                        type="button"
                        aria-label={t("qty_decrease", { name })}
                        aria-disabled={line.quantity <= 1 || undefined}
                        onClick={() => change(key, line.quantity - 1)}
                        className="inline-flex size-11 items-center justify-center rounded-l-control hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-disabled:opacity-40"
                      >
                        <Minus aria-hidden="true" className="size-4" />
                      </button>
                      <span className="min-w-10 text-center font-medium tabular-nums" data-qty>
                        <span aria-hidden="true">{line.quantity}</span>
                        <span className="sr-only">{`${t("quantity")} ${line.quantity}`}</span>
                      </span>
                      <button
                        type="button"
                        aria-label={t("qty_increase", { name })}
                        onClick={() => change(key, line.quantity + 1)}
                        className="inline-flex size-11 items-center justify-center rounded-r-control hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        <Plus aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  ) : null}
                  {row ? (
                    <p className="min-w-20 font-semibold tabular-nums text-fg" data-line-total>
                      <span className="sr-only">{t("line_total")} </span>
                      {money(row.lineTotal)}
                    </p>
                  ) : null}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-remove={key}
                    aria-label={t("remove_name", { name })}
                    onClick={() => remove(key)}
                  >
                    {t("remove")}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>

        <section
          aria-labelledby="dessert-cart-summary"
          className="flex h-fit flex-col gap-4 rounded-card border border-border bg-surface p-6 shadow-card lg:col-start-2 lg:row-span-2 lg:row-start-1"
        >
          <h2 id="dessert-cart-summary" className="sr-only">
            {t("subtotal")}
          </h2>
          <p className="flex items-baseline justify-between gap-3 text-lg">
            <span className="font-medium text-fg">{t("subtotal")}</span>
            <span className="font-display text-xl font-semibold tabular-nums text-fg" data-subtotal>
              {money(state.subtotal)}
            </span>
          </p>
          {chargeTaxes && <p className="text-sm text-fg-muted">{t("taxes_note")}</p>}
          {earliest.pickup || earliest.delivery ? (
            <div className="flex flex-col gap-1 border-t border-border pt-4 text-sm text-fg" data-earliest>
              <p className="font-medium">{t("earliest_label")}</p>
              {earliest.pickup ? <p>{t("earliest_pickup", { date: earliest.pickup })}</p> : null}
              {earliest.delivery ? <p>{t("earliest_delivery", { date: earliest.delivery })}</p> : null}
            </div>
          ) : null}
          {state.unavailable.length > 0 ? (
            <p role="alert" data-blocked className="text-sm font-medium text-danger">
              {t("unavailable_summary")}
            </p>
          ) : null}
        </section>
        {/* After the summary in the page order, so reading and tab order match the screen on phones (one
            column). From `lg` it sits under the items in the wide column and the summary stays beside it. */}
        <CartCheckout
          chargeTaxes={chargeTaxes}
          locale={locale}
          lines={state.valid}
          subtotal={state.subtotal}
          canContinue={state.canContinue}
          schedule={schedule}
          latest={latest}
        />
      </div>
    </div>
  )
}

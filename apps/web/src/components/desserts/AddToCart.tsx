"use client"

import { useId, useState, type FormEvent } from "react"
import { useTranslations } from "next-intl"
import { Button, buttonVariants } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { formatMoney } from "@/lib/storefront/format"
import type { Locale } from "@/i18n/locales"
import { cn } from "@/lib/utils"
import { MAX_LINES, MAX_QUANTITY, addToCart, itemName, lineKey } from "./cart"
import { readCart, writeCart } from "./cart-store"

export interface AddToCartProps {
  locale: Locale
  dessertId: number
  title: string
  variants: readonly { id: string; flavour: string; size: string | null; price: number }[]
}

/** Flavour (and size) choice, quantity and the add button. Rendered only while ordering is open. */
export function AddToCart({ locale, dessertId, title, variants }: AddToCartProps) {
  const t = useTranslations("storefront.desserts")
  const id = useId()
  const [variantId, setVariantId] = useState(variants[0]?.id ?? "")
  const [quantity, setQuantity] = useState("1")
  const [error, setError] = useState<string | null>(null)
  const [badQuantity, setBadQuantity] = useState(false)
  const [status, setStatus] = useState("")
  const [added, setAdded] = useState(false)

  const label = (v: AddToCartProps["variants"][number]) =>
    v.size ? t("option_with_size", { flavour: v.flavour, size: v.size }) : v.flavour

  function submit(event: FormEvent) {
    event.preventDefault()
    const wanted = Number(quantity)
    if (!/^\d+$/.test(quantity.trim()) || wanted < 1 || wanted > MAX_QUANTITY) {
      setStatus("")
      setError(t("error_quantity", { max: MAX_QUANTITY }))
      setBadQuantity(true)
      return
    }
    const variant = variants.find((v) => v.id === variantId)
    if (!variant) return
    const name = itemName({ title, flavour: variant.flavour, size: variant.size })
    const result = addToCart(readCart(), { dessertId, variantId, name }, wanted)
    if (result.outcome === "lines_full") {
      setStatus("")
      setError(t("error_lines_full", { max: MAX_LINES }))
      setBadQuantity(false)
      return
    }
    writeCart(result.cart)
    const now = result.cart.find((l) => lineKey(l.dessertId, l.variantId) === lineKey(dessertId, variantId))?.quantity ?? wanted
    setError(null)
    setBadQuantity(false)
    setAdded(true)
    setStatus(
      result.outcome === "capped"
        ? t("added_capped", { name, max: MAX_QUANTITY })
        : t("added", { name, quantity: now }),
    )
  }

  const errorId = `${id}-error`
  return (
    <form onSubmit={submit} noValidate data-add-to-cart className="flex flex-col gap-5">
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1 font-medium text-fg">{t("option_legend")}</legend>
        {variants.map((v) => (
          <label
            key={v.id}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-control border border-border bg-surface px-4 py-2",
              "has-[:checked]:border-primary has-[:checked]:bg-primary-light/10",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
            )}
          >
            <span className="flex min-w-0 items-center gap-3">
              <input
                type="radio"
                name={`${id}-variant`}
                value={v.id}
                checked={variantId === v.id}
                onChange={() => setVariantId(v.id)}
                className="size-4 accent-primary"
              />
              <span className="min-w-0 break-words">{label(v)}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{formatMoney(v.price, locale)}</span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-qty`} className="font-medium text-fg">
          {t("quantity")}
        </label>
        <input
          id={`${id}-qty`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          aria-invalid={badQuantity || undefined}
          aria-describedby={`${id}-hint${error ? ` ${errorId}` : ""}`}
          className="h-11 w-28 rounded-control border border-border bg-surface px-3 text-base tabular-nums text-fg focus-visible:border-focus focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-invalid:border-danger"
        />
        <p id={`${id}-hint`} className="text-sm text-fg-muted">
          {t("quantity_hint", { max: MAX_QUANTITY })}
        </p>
        {error ? (
          <p id={errorId} role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" variant="cta">
          {t("add")}
        </Button>
        {added ? (
          <Link href="/desserts/cart" className={cn(buttonVariants({ variant: "link" }), "h-11")}>
            {t("view_cart")}
          </Link>
        ) : null}
      </div>
      <p role="status" aria-live="polite" data-add-status className="min-h-6 text-fg">
        {status}
      </p>
    </form>
  )
}

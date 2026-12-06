"use client"

import { useTranslations } from "next-intl"
import { forwardRef } from "react"

import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import { formatMoney } from "@/lib/storefront/format"
import type { Locale } from "@/modules/_shared"

import type { ExperienceProduct } from "../data"
import { Panel } from "./Panel"

/** Mock portion pricing until real cake pricing exists (decision D1 in the concept). */
export const PORTIONS = [
  { n: 8, cents: 9500 },
  { n: 12, cents: 12500 },
  { n: 20, cents: 18000 },
  { n: 30, cents: 26000 },
] as const

type Props = {
  locale: Locale
  motion: boolean
  cakes: ExperienceProduct[]
  flavour: number
  onFlavour: (i: number) => void
  portions: number
  onPortions: (n: number) => void
  message: string
  onMessage: (v: string) => void
  orderHref: string
}

const chip = (on: boolean) =>
  cn(
    "rounded-full border px-4 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
    on ? "border-fg bg-fg text-bg" : "border-border bg-surface/70 text-fg hover:border-fg",
  )

export const CreateSection = forwardRef<HTMLElement, Props>(function CreateSection(p, ref) {
  const t = useTranslations("experience")
  const flavours = t.raw("create.flavours") as string[]
  return (
    <section ref={ref} id="creer" aria-labelledby="create-title" className={cn("relative", p.motion && "min-h-[330vh]")}>
      <Panel motion={p.motion} align="start">
        <p className="text-sm font-medium uppercase tracking-[0.14em] text-fg-muted">{t("create.eyebrow")}</p>
        <h1 id="create-title" className="font-display text-[clamp(2.4rem,1.4rem+4vw,4.5rem)] font-semibold leading-[1.02] text-fg text-balance">
          {t("create.title")}
        </h1>
        <p className="text-lg text-fg-muted">{t("create.body")}</p>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm text-fg-muted">{t("create.flavours_label")}</legend>
          <div className="flex flex-wrap gap-2">
            {flavours.map((f, i) => (
              <button key={f} type="button" aria-pressed={p.flavour === i} className={chip(p.flavour === i)} onClick={() => p.onFlavour(i)}>
                {f}
              </button>
            ))}
          </div>
        </fieldset>
      </Panel>

      <Panel motion={p.motion} align="center">
        <h2 className="font-display text-[clamp(2rem,1.4rem+2.4vw,3.2rem)] font-semibold leading-tight text-fg">{t("create.size_title")}</h2>
        <p className="text-fg-muted">{t("create.size_body")}</p>
        <div className="grid grid-cols-2 gap-2">
          {PORTIONS.map((o) => (
            <button key={o.n} type="button" aria-pressed={p.portions === o.n} onClick={() => p.onPortions(o.n)}
              className={cn(chip(p.portions === o.n), "flex flex-col items-start rounded-card px-4 py-3")}>
              <span className="font-display text-xl font-semibold">{t("create.portions", { n: o.n })}</span>
              <span className={cn("text-sm", p.portions === o.n ? "text-bg/75" : "text-fg-muted")}>
                {t("create.from", { price: formatMoney(o.cents, p.locale) })}
              </span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel motion={p.motion} align="end">
        <h2 className="font-display text-[clamp(2rem,1.4rem+2.4vw,3.2rem)] font-semibold leading-tight text-fg">{t("create.message_title")}</h2>
        <p className="text-fg-muted">{t("create.message_body")}</p>
        <label htmlFor="cake-message" className="sr-only">{t("create.message_label")}</label>
        <input id="cake-message" value={p.message} maxLength={24} placeholder={t("create.message_placeholder")}
          onChange={(e) => p.onMessage(e.target.value)}
          className="h-14 w-full rounded-control border border-border bg-surface px-4 font-display text-2xl text-fg focus-visible:outline-2 focus-visible:outline-focus" />
        <div className="flex flex-wrap items-center gap-4">
          <a href={p.orderHref} target="_blank" rel="noopener noreferrer"
            className="inline-flex h-14 items-center rounded-control bg-primary px-8 text-lg font-medium text-primary-fg shadow-card transition hover:shadow-raised">
            {t("create.cta")}
          </a>
          <span className="text-sm text-fg-muted">{t("create.lead_time")}</span>
        </div>
        <CakeList cakes={p.cakes} />
      </Panel>
    </section>
  )
})

function CakeList({ cakes }: { cakes: ExperienceProduct[] }) {
  const t = useTranslations("experience")
  if (cakes.length === 0) return null
  return (
    <div className="mt-2 flex flex-col gap-3 border-t border-border pt-4">
      <p className="text-sm uppercase tracking-[0.12em] text-fg-muted">{t("create.gallery_title")}</p>
      <ul className="flex flex-col gap-3">
        {cakes.map((c) => (
          <li key={c.id} className="flex items-baseline justify-between gap-4">
            <div className="min-w-0">
              <p className="font-medium text-fg">{c.title}</p>
              {c.learn && (
                <Link href={{ pathname: "/courses/[slug]", params: { slug: c.learn.slug } }} className="text-sm text-fg-muted underline underline-offset-4 hover:text-fg">
                  {t("learn_link")} · {c.learn.title}
                </Link>
              )}
            </div>
            <span className="shrink-0 text-sm tabular-nums text-fg-muted">{c.priceDisplay}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

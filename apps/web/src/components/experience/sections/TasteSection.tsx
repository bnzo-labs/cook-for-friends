"use client"

import { useTranslations } from "next-intl"
import { forwardRef, type RefObject } from "react"

import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"

import type { ExperienceProduct } from "../data"
import { isBoxFull, type Box } from "../lib/box"

type Props = {
  motion: boolean
  desserts: ExperienceProduct[]
  active: number
  box: Box
  onAdd: (p: ExperienceProduct) => void
  trackRef: RefObject<HTMLDivElement | null>
}

/** Pinned horizontal track. Each card lines up with one dessert in the 3D scene. */
export const TasteSection = forwardRef<HTMLElement, Props>(function TasteSection(p, ref) {
  const t = useTranslations("experience")
  const full = isBoxFull(p.box)
  return (
    <section ref={ref} id="gouter" aria-labelledby="taste-title" className={cn("relative overflow-hidden", p.motion ? "h-screen" : "py-16")}>
      <div className={cn("flex h-full flex-col", p.motion ? "justify-end pb-28 md:justify-center md:pb-0" : "gap-8")}>
        <div className="mx-auto w-full max-w-6xl px-[max(16px,env(safe-area-inset-left,0px))]">
          <div className={cn("max-w-md rounded-card p-5", p.motion && "bg-bg/75 backdrop-blur-md")}>
            <h2 id="taste-title" className="font-display text-[clamp(1.8rem,1.3rem+2vw,2.8rem)] font-semibold leading-tight text-fg">{t("taste.title")}</h2>
            <p className="mt-2 text-fg-muted">{t("taste.body")}</p>
          </div>
        </div>
        <div
          ref={p.trackRef}
          className={cn(
            "mt-6 flex gap-4 px-[max(16px,env(safe-area-inset-left,0px))] md:pl-[max(16px,calc((100vw-72rem)/2+16px))]",
            p.motion ? "w-max will-change-transform md:pr-[45vw]" : "snap-x overflow-x-auto pb-4",
          )}
        >
          {p.desserts.map((d, i) => (
            <article
              key={d.id}
              className={cn(
                "flex w-[min(78vw,18rem)] shrink-0 snap-start flex-col gap-3 rounded-card border bg-surface/90 p-5 backdrop-blur transition-[border-color,transform] duration-300",
                p.motion && i === p.active ? "border-fg md:-translate-y-2" : "border-border",
              )}
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-xl font-semibold text-fg">{d.title}</h3>
                <span className="shrink-0 tabular-nums text-fg">{d.priceDisplay}</span>
              </div>
              {d.tagline && <p className="text-sm text-fg-muted">{d.tagline}</p>}
              <button
                type="button"
                disabled={full}
                onClick={() => p.onAdd(d)}
                className="mt-auto h-11 rounded-control bg-fg px-4 text-sm font-medium text-bg transition hover:opacity-90 disabled:opacity-40"
              >
                {full ? t("taste.full") : `+ ${t("taste.add")}`}
              </button>
              {d.learn && (
                <Link href={{ pathname: "/courses/[slug]", params: { slug: d.learn.slug } }} className="text-sm text-fg-muted underline underline-offset-4 hover:text-fg">
                  {t("learn_link")}
                </Link>
              )}
            </article>
          ))}
          <article className="flex w-[min(78vw,18rem)] shrink-0 snap-start flex-col justify-between gap-4 rounded-card border border-dashed border-fg/40 bg-surface/70 p-5">
            <p className="font-display text-xl font-semibold text-fg">{t("taste.event")}</p>
            <a href="mailto:bonjour@example.com" className="text-sm font-medium text-fg underline underline-offset-4">{t("taste.event_cta")}</a>
          </article>
        </div>
      </div>
    </section>
  )
})

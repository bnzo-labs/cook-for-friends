"use client"

import { useTranslations } from "next-intl"
import { forwardRef, useState } from "react"

import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import { formatMoney, formatSessionDate } from "@/lib/storefront/format"
import type { Locale } from "@/modules/_shared"

import type { ExperienceClass } from "../data"

const LOW_SEATS = 3
type Filter = "all" | "in_person" | "online"

export const LearnSection = forwardRef<HTMLElement, { locale: Locale; motion: boolean; classes: ExperienceClass[] }>(
  function LearnSection({ locale, motion, classes }, ref) {
    const t = useTranslations("experience")
    const [filter, setFilter] = useState<Filter>("all")
    const shown = classes.filter((c) => filter === "all" || c.format === filter)
    return (
      <section ref={ref} id="apprendre" aria-labelledby="learn-title" className="relative">
        <div className={cn("flex justify-center px-[max(16px,env(safe-area-inset-left,0px))]", motion ? "min-h-[120vh] items-start pt-[12vh]" : "py-16")}>
          <div className="max-w-2xl text-center">
            <h2 id="learn-title" className="font-display text-[clamp(3rem,1.6rem+6vw,7rem)] font-semibold leading-none text-fg">{t("learn.title")}</h2>
            <p className="mx-auto mt-4 max-w-md text-lg text-fg-muted">{t("learn.body")}</p>
          </div>
        </div>

        <div className="relative px-[max(16px,env(safe-area-inset-left,0px))] pb-32">
          <div className="mx-auto max-w-6xl rounded-card bg-bg/85 p-5 shadow-raised backdrop-blur-md md:p-8">
            <div role="group" aria-label={t("learn.filter_all")} className="mb-6 flex flex-wrap gap-2">
              {(["all", "in_person", "online"] as const).map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
                  className={cn("rounded-full border px-4 py-2 text-sm transition-colors", filter === f ? "border-fg bg-fg text-bg" : "border-border text-fg hover:border-fg")}>
                  {t(`learn.filter_${f}`)}
                </button>
              ))}
            </div>
            <ul className="grid gap-4 md:grid-cols-2">
              {shown.map((c) => <ClassCard key={c.id} c={c} locale={locale} />)}
            </ul>
            <p className="mt-6 text-sm text-fg-muted">{t("learn.gift")} →</p>
          </div>
        </div>
      </section>
    )
  },
)

function ClassCard({ c, locale }: { c: ExperienceClass; locale: Locale }) {
  const t = useTranslations("experience")
  const s = c.nextSession
  const seats = s?.seatsLeft ?? null
  return (
    <li className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5">
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-fg-muted">{c.format === "online" ? t("learn.online") : t("learn.in_person")}</p>
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-display text-2xl font-semibold leading-tight text-fg">{c.title}</h3>
        <span className="shrink-0 tabular-nums text-fg">{formatMoney(c.priceCents, locale)}</span>
      </div>
      {c.summary && <p className="text-sm text-fg-muted">{c.summary}</p>}
      {c.format === "in_person" && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {s ? (
            <>
              <span className="text-fg">{formatSessionDate(s.startsAt, locale)}</span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-medium",
                  seats === 0 ? "bg-surface-muted text-fg-muted" : seats !== null && seats <= LOW_SEATS ? "bg-seats-low/25 text-fg" : "bg-seats-ok/15 text-seats-ok-fg",
                )}
              >
                {seats === 0 ? t("learn.sold_out") : t("learn.seats_left", { n: seats ?? 0 })}
              </span>
            </>
          ) : (
            <span className="text-fg-muted">{t("learn.no_session")}</span>
          )}
        </p>
      )}
      <Link href={{ pathname: "/courses/[slug]", params: { slug: c.slug } }}
        className="mt-auto inline-flex h-11 items-center justify-center rounded-control bg-primary px-5 font-medium text-primary-fg shadow-card transition hover:shadow-raised">
        {c.format === "online" ? t("learn.start_online") : t("learn.reserve")}
      </Link>
    </li>
  )
}

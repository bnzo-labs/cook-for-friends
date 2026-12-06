"use client"

import { useTranslations } from "next-intl"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import { formatMoney, formatSessionDate } from "@/lib/storefront/format"
import type { Locale } from "@/modules/_shared"

import type { ExperienceClass } from "./data"
import type { Chapter } from "./lib/beats"
import { BOX_SIZES, boxCount, boxTotalCents, type Box } from "./lib/box"

type Props = {
  locale: Locale
  chapter: Chapter
  box: Box
  onResize: (size: number) => void
  orderHref: string
  nextClass: ExperienceClass | null
}

const btn = "inline-flex h-11 shrink-0 items-center rounded-control bg-primary px-4 text-sm font-medium text-primary-fg transition hover:opacity-90"

/** Persistent CTA bar. Rewrites itself per chapter so a buying action is always one tap away. */
export function Dock({ locale, chapter, box, onResize, orderHref, nextClass }: Props) {
  const t = useTranslations("experience")
  const count = boxCount(box)
  const label = t(`chapters.${chapter}`)

  let line: string
  let action: React.ReactNode
  if (chapter === "create") {
    line = t("dock.create")
    action = <a href={orderHref} target="_blank" rel="noopener noreferrer" className={btn}>{t("dock.create_cta")}</a>
  } else if (chapter === "taste") {
    line = count === 0
      ? t("dock.taste_empty", { size: box.size })
      : t("dock.taste", { size: box.size, count, total: formatMoney(boxTotalCents(box), locale) })
    action = (
      <button type="button" disabled={count === 0} className={cn(btn, "disabled:opacity-40")} onClick={() => toast(t("dock.checkout_pending"))}>
        {t("dock.taste_cta")}
      </button>
    )
  } else {
    const s = nextClass?.nextSession
    line = s
      ? t("dock.learn", { date: formatSessionDate(s.startsAt, locale), seats: t("learn.seats_left", { n: s.seatsLeft }) })
      : t("dock.learn_none")
    action = nextClass
      ? <Link href={{ pathname: "/courses/[slug]", params: { slug: nextClass.slug } }} className={btn}>{t("learn.reserve")}</Link>
      : <Link href="/courses" className={btn}>{t("dock.learn_cta")}</Link>
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-[max(12px,env(safe-area-inset-left,0px))] pb-[calc(env(safe-area-inset-bottom,0px)+12px)]">
      <div role="region" aria-label={label} aria-live="polite"
        className="pointer-events-auto flex w-full max-w-xl items-center justify-between gap-3 rounded-card bg-fg py-2 pl-4 pr-2 text-bg shadow-raised">
        <div className="min-w-0">
          <p className="text-[0.65rem] uppercase tracking-[0.14em] opacity-60">{label}</p>
          <p className="truncate text-sm font-medium">{line}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {chapter === "taste" && (
            <div role="group" aria-label={t("dock.box_size")} className="hidden gap-1 sm:flex">
              {BOX_SIZES.map((s) => (
                <button key={s} type="button" aria-pressed={box.size === s} onClick={() => onResize(s)}
                  className={cn("h-9 w-9 rounded-full text-xs tabular-nums", box.size === s ? "bg-bg text-fg" : "text-bg/70 hover:text-bg")}>
                  {s}
                </button>
              ))}
            </div>
          )}
          {action}
        </div>
      </div>
    </div>
  )
}

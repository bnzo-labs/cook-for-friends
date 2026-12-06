"use client"

import { useTranslations } from "next-intl"
import { useCallback, useMemo, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import type { Locale } from "@/modules/_shared"

import type { ExperienceData, ExperienceProduct } from "./data"
import { Dock } from "./Dock"
import { activeDessert, CHAPTER_OF, type Chapter, type SectionId } from "./lib/beats"
import { addToBox, emptyBox, resizeBox, type Box } from "./lib/box"
import { CreateSection, PORTIONS } from "./sections/CreateSection"
import { Interlude } from "./sections/Interlude"
import { LearnSection } from "./sections/LearnSection"
import { TasteSection } from "./sections/TasteSection"
import type { ExperienceScene } from "./scene/ExperienceScene"
import { useExperienceScroll, type SectionRefs } from "./useExperienceScroll"

const TINT: Record<Chapter, string> = {
  create: "color-mix(in oklab, var(--color-primary) 10%, var(--color-bg))",
  taste: "color-mix(in oklab, var(--color-warning) 18%, var(--color-bg))",
  learn: "color-mix(in oklab, var(--color-info) 14%, var(--color-bg))",
}

function orderUrl(cake: ExperienceProduct | undefined, portions: number, message: string, flavour: string): string {
  if (!cake?.externalUrl) return "/products"
  const url = new URL(cake.externalUrl)
  url.searchParams.set("portions", String(portions))
  url.searchParams.set("flavour", flavour)
  if (message.trim()) url.searchParams.set("message", message.trim())
  return url.toString()
}

export function Experience({ locale, data }: { locale: Locale; data: ExperienceData }) {
  const t = useTranslations("experience")
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const create = useRef<HTMLElement>(null)
  const cut = useRef<HTMLElement>(null)
  const taste = useRef<HTMLElement>(null)
  const rewind = useRef<HTMLElement>(null)
  const learn = useRef<HTMLElement>(null)
  const sections = useMemo<SectionRefs>(() => ({ create, cut, taste, rewind, learn }), [])

  const [chapter, setChapter] = useState<Chapter>("create")
  const [dessert, setDessert] = useState(0)
  const [flavour, setFlavour] = useState(0)
  const [portions, setPortions] = useState<number>(PORTIONS[1].n)
  const [message, setMessage] = useState(() => t("create.default_message"))
  const [box, setBox] = useState<Box>(() => emptyBox())

  const onBeat = useCallback((section: SectionId, p: number) => {
    setChapter((c) => (c === CHAPTER_OF[section] ? c : CHAPTER_OF[section]))
    if (section === "taste") {
      const i = activeDessert(p, data.desserts.length)
      setDessert((d) => (d === i ? d : i))
    }
  }, [data.desserts.length])

  const messageRef = useRef(message)
  const onSceneReady = useCallback((scene: ExperienceScene) => scene.setTopperText(messageRef.current || " "), [])
  const { motion, sceneRef, scrollTo } = useExperienceScroll({ canvas: canvasRef, sections, track: trackRef, onBeat, onSceneReady })

  const onMessage = (v: string) => {
    setMessage(v)
    messageRef.current = v
    sceneRef.current?.setTopperText(v || " ")
  }

  const flavours = t.raw("create.flavours") as string[]
  const orderHref = orderUrl(data.cakes[0], portions, message, flavours[flavour] ?? "")
  const nextClass = data.classes.find((c) => c.nextSession && c.nextSession.seatsLeft > 0) ?? data.classes[0] ?? null
  const jump: Record<Chapter, SectionId> = { create: "create", taste: "cut", learn: "learn" }

  return (
    <div className="relative isolate">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 transition-[background-color] duration-700" style={{ backgroundColor: TINT[chapter] }} />
      {motion && <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />}

      <nav aria-label={t("nav_label")} className="fixed right-[max(12px,env(safe-area-inset-right,0px))] top-24 z-30 hidden flex-col gap-1 md:flex">
        {(Object.keys(jump) as Chapter[]).map((c) => (
          <button key={c} type="button" onClick={() => scrollTo(sections[jump[c]].current)} aria-current={chapter === c ? "step" : undefined}
            className={cn("rounded-full px-3 py-1.5 text-right text-xs uppercase tracking-[0.12em] transition-colors",
              chapter === c ? "bg-fg text-bg" : "bg-bg/60 text-fg-muted backdrop-blur hover:text-fg")}>
            {t(`chapters.${c}`)}
          </button>
        ))}
        <span className="mt-2 rounded-full border border-dashed border-fg/30 px-3 py-1 text-[0.65rem] text-fg-muted">{t("prototype_badge")}</span>
      </nav>

      <CreateSection ref={create} locale={locale} motion={motion} cakes={data.cakes}
        flavour={flavour} onFlavour={setFlavour} portions={portions} onPortions={setPortions}
        message={message} onMessage={onMessage} orderHref={orderHref} />

      <Interlude ref={cut} id="la-coupe" motion={motion} height="min-h-[170vh]">
        <h2 className="font-display text-[clamp(3.5rem,2rem+8vw,9rem)] font-semibold leading-none text-fg">{t("cut.title")}</h2>
        <p className="mt-4 text-lg text-fg-muted">{t("cut.body")}</p>
      </Interlude>

      <TasteSection ref={taste} motion={motion} desserts={data.desserts} active={dessert} box={box}
        onAdd={(d) => setBox((b) => addToBox(b, { productId: d.id, title: d.title, unitCents: d.priceFromCents ?? 0 }))}
        trackRef={trackRef} />

      <Interlude ref={rewind} id="la-recette" motion={motion} height="min-h-[190vh]">
        <p className="font-display text-[clamp(1.8rem,1.2rem+2.6vw,3.4rem)] font-semibold leading-tight text-fg text-balance">{t("rewind.line")}</p>
      </Interlude>

      <LearnSection ref={learn} locale={locale} motion={motion} classes={data.classes} />

      <section aria-labelledby="doors-title" className="relative bg-bg px-[max(16px,env(safe-area-inset-left,0px))] pb-36 pt-16">
        <div className="mx-auto max-w-6xl">
          <h2 id="doors-title" className="font-display text-3xl font-semibold text-fg">{t("doors.title")}</h2>
          <div className="mt-6 grid gap-3 md:grid-cols-3">
            {(["cake", "desserts", "classes"] as const).map((d, i) => (
              <button key={d} type="button" onClick={() => scrollTo(sections[(["create", "taste", "learn"] as const)[i]!].current)}
                className="rounded-card border border-border bg-surface p-6 text-left font-display text-xl font-semibold text-fg transition hover:border-fg">
                {t(`doors.${d}`)} →
              </button>
            ))}
          </div>
        </div>
      </section>

      <Dock locale={locale} chapter={chapter} box={box} onResize={(s) => setBox((b) => resizeBox(b, s))} orderHref={orderHref} nextClass={nextClass} />
    </div>
  )
}

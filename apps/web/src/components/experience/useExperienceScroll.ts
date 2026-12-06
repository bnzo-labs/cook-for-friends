"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from "react"

import type { SectionId } from "./lib/beats"
import type { ExperienceScene } from "./scene/ExperienceScene"

export type SectionRefs = Record<SectionId, RefObject<HTMLElement | null>>

type Options = {
  canvas: RefObject<HTMLCanvasElement | null>
  sections: SectionRefs
  /** Horizontal dessert track inside the taste section. */
  track: RefObject<HTMLElement | null>
  onBeat: (section: SectionId, t: number) => void
  onSceneReady?: (scene: ExperienceScene) => void
}

type Lenis = import("lenis").default

let webgl: boolean | null = null
function webglAvailable(): boolean {
  if (webgl !== null) return webgl
  try {
    const c = document.createElement("canvas")
    webgl = Boolean(c.getContext("webgl2") ?? c.getContext("webgl"))
  } catch {
    webgl = false
  }
  return webgl
}

const REDUCE = "(prefers-reduced-motion: reduce)"
const subscribeMotion = (cb: () => void) => {
  const mq = window.matchMedia(REDUCE)
  mq.addEventListener("change", cb)
  return () => mq.removeEventListener("change", cb)
}
const motionSnapshot = () => !window.matchMedia(REDUCE).matches && webglAvailable()
const motionServerSnapshot = () => false

/**
 * Wires Lenis smooth scroll, GSAP ScrollTrigger and the WebGL scene.
 * Heavy libraries load only here (dynamic import), so the route's first
 * paint is plain HTML. With reduced motion or no WebGL, `motion` stays false
 * and the page renders as a normal static storefront.
 */
export function useExperienceScroll({ canvas, sections, track, onBeat, onSceneReady }: Options) {
  const motion = useSyncExternalStore(subscribeMotion, motionSnapshot, motionServerSnapshot)
  const sceneRef = useRef<ExperienceScene | null>(null)
  const lenisRef = useRef<Lenis | null>(null)
  const onBeatRef = useRef(onBeat)
  const readyRef = useRef(onSceneReady)
  useLayoutEffect(() => {
    onBeatRef.current = onBeat
    readyRef.current = onSceneReady
  })

  useEffect(() => {
    if (!motion || !canvas.current) return
    let cancelled = false
    let cleanup = () => {}

    void (async () => {
      const [{ gsap }, { ScrollTrigger }, { default: LenisCtor }, { ExperienceScene }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("lenis"),
        import("./scene/ExperienceScene"),
      ])
      if (cancelled || !canvas.current) return
      gsap.registerPlugin(ScrollTrigger)

      const scene = new ExperienceScene(canvas.current)
      sceneRef.current = scene
      readyRef.current?.(scene)
      const lenis = new LenisCtor({ lerp: 0.1 })
      lenisRef.current = lenis
      lenis.on("scroll", ScrollTrigger.update)
      const tick = (time: number) => lenis.raf(time * 1000)
      gsap.ticker.add(tick)
      gsap.ticker.lagSmoothing(0)

      const report = (id: SectionId, p: number) => {
        scene.setState(id, p)
        onBeatRef.current(id, p)
      }
      // Triggers must be created in page order: the pinned taste section adds
      // spacing that every later trigger's start/end depends on.
      const ctx = gsap.context(() => {
        const plain = (id: SectionId) => {
          const el = sections[id].current
          if (!el) return
          ScrollTrigger.create({
            trigger: el,
            start: id === "create" ? "top top" : "top bottom",
            end: id === "learn" ? "center center" : "bottom bottom",
            onUpdate: (self) => self.isActive && report(id, self.progress),
            onToggle: (self) => self.isActive && report(id, self.progress),
          })
        }
        plain("create")
        plain("cut")
        const taste = sections.taste.current
        const strip = track.current
        if (taste && strip) {
          const distance = () => Math.max(0, strip.scrollWidth - window.innerWidth)
          gsap.to(strip, {
            x: () => -distance(),
            ease: "none",
            scrollTrigger: {
              trigger: taste,
              start: "top top",
              end: () => `+=${distance() + window.innerHeight * 0.5}`,
              pin: true,
              scrub: true,
              invalidateOnRefresh: true,
              onUpdate: (self) => report("taste", self.progress),
              onToggle: (self) => self.isActive && report("taste", self.progress),
            },
          })
        }
        plain("rewind")
        plain("learn")
      })

      const onResize = () => scene.resize()
      window.addEventListener("resize", onResize)
      ScrollTrigger.refresh()

      cleanup = () => {
        window.removeEventListener("resize", onResize)
        ctx.revert()
        gsap.ticker.remove(tick)
        lenis.destroy()
        scene.dispose()
        sceneRef.current = null
        lenisRef.current = null
      }
    })()

    return () => {
      cancelled = true
      cleanup()
    }
  }, [motion, canvas, sections, track])

  const scrollTo = useCallback((el: HTMLElement | null) => {
    if (!el) return
    if (lenisRef.current) lenisRef.current.scrollTo(el, { offset: 0, duration: 1.4 })
    else el.scrollIntoView({ behavior: "smooth" })
  }, [])

  return { motion, sceneRef, scrollTo }
}

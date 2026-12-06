/**
 * Scroll choreography for the storefront experience (W5 prototype).
 * Pure functions only: every section reports a local progress 0..1 and the
 * 3D scene derives its state from (section, t). No DOM, no three.js here.
 */

export const SECTIONS = ["create", "cut", "taste", "rewind", "learn"] as const
export type SectionId = (typeof SECTIONS)[number]

/** Which brand chapter a section belongs to (drives chips, dock, tint). */
export type Chapter = "create" | "taste" | "learn"

export const CHAPTER_OF: Record<SectionId, Chapter> = {
  create: "create",
  cut: "taste",
  taste: "taste",
  rewind: "learn",
  learn: "learn",
}

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Progress of `t` inside the window [from, to], clamped to 0..1. */
export function windowed(t: number, from: number, to: number): number {
  if (to <= from) return t >= to ? 1 : 0
  return clamp01((t - from) / (to - from))
}

/** Smooth ease-in-out, 0..1 → 0..1. */
export const easeInOut = (x: number): number => {
  const c = clamp01(x)
  return c * c * (3 - 2 * c)
}

/** Ease-out with a small overshoot, used for things that drop or pop in. */
export const easeOutBack = (x: number): number => {
  const c = clamp01(x)
  if (c === 0 || c === 1) return c
  const s = 1.70158
  const u = c - 1
  return 1 + (s + 1) * u * u * u + s * u * u
}

/** The "create" beat split into its build phases. */
export function createPhases(t: number) {
  return {
    /** Each of the 3 sponge layers drops in, staggered. */
    layers: [0, 1, 2].map((i) => easeOutBack(windowed(t, 0.02 + i * 0.09, 0.16 + i * 0.09))),
    frosting: easeInOut(windowed(t, 0.36, 0.55)),
    piping: windowed(t, 0.56, 0.78),
    flowers: easeOutBack(windowed(t, 0.72, 0.88)),
    topper: easeOutBack(windowed(t, 0.86, 0.98)),
  }
}

/** Which of the 3 create panels (flavour / size / message) a reader is on. */
export function createPanel(t: number): 0 | 1 | 2 {
  if (t < 0.36) return 0
  if (t < 0.7) return 1
  return 2
}

export type DessertBlend = {
  /** Index of the dessert being shown (or leaving). */
  from: number
  /** Index of the dessert arriving. Equal to `from` when settled. */
  to: number
  /** 0 = fully `from`, 1 = fully `to`. */
  mix: number
}

/**
 * Horizontal dessert track: `count` desserts, each holds for most of its
 * slot and morphs into the next in the last `morph` fraction of the slot.
 */
export function dessertBlend(t: number, count: number, morph = 0.35): DessertBlend {
  if (count <= 1) return { from: 0, to: 0, mix: 0 }
  const pos = clamp01(t) * (count - 1)
  const from = Math.min(Math.floor(pos), count - 1)
  if (from === count - 1) return { from, to: from, mix: 0 }
  const local = pos - from
  const mix = easeInOut(windowed(local, 1 - morph, 1))
  return { from, to: from + 1, mix }
}

/** The dessert a reader should treat as "current" (for labels and CTAs). */
export function activeDessert(t: number, count: number): number {
  const b = dessertBlend(t, count)
  return b.mix >= 0.5 ? b.to : b.from
}

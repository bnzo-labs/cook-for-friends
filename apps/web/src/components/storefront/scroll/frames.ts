/** Pure helpers for the cake scroll. No DOM access, so they can be unit tested. */

export const FRAME_COUNT = 848
export const FPS = 30
/** Share of the scroll range after which the last picture simply holds. */
export const HOLD_AT = 0.97
/** Time constant (ms) of the easing between the scroll position and the shown picture. */
export const SETTLE_MS = 95
/** A seek that gets no answer is given up after this long (ms). */
export const SEEK_TIMEOUT_MS = 1000

export type Shape = "wide" | "tall"
export type Format = "webm" | "mp4"

export const MEDIA_BASE = "/scroll/cake-v1"

export function mediaUrl(shape: Shape, format: Format): string {
  return `${MEDIA_BASE}/${shape}.${format}`
}

/** Screens as tall as or taller than they are wide get the tall video. */
export const TALL_QUERY = "(max-aspect-ratio: 1/1)"
export const REDUCED_QUERY = "(prefers-reduced-motion: reduce)"

/** 0 at the start of the scene, 1 once the scene has scrolled its whole range. */
export function scrollProgress(scrolled: number, range: number): number {
  if (!(range > 0)) return 0
  return Math.min(1, Math.max(0, scrolled / range))
}

/** Frame position (fractional) for a scroll progress; the last picture holds at the end. */
export function framePosition(progress: number): number {
  return Math.min(1, Math.max(0, progress) / HOLD_AT) * (FRAME_COUNT - 1)
}

/** Move `position` towards `target`, frame-rate independent. */
export function ease(position: number, target: number, elapsedMs: number): number {
  return position + (target - position) * (1 - Math.exp(-Math.max(0, elapsedMs) / SETTLE_MS))
}

/** Time in the video that shows frame `index` (middle of its interval). */
export function frameTime(index: number): number {
  return (index + 0.5) / FPS
}

/** 0..1 amount of the bottom fade into the page, rising over the last part of the scroll. */
export function fadeAmount(progress: number): number {
  const t = Math.min(1, Math.max(0, (progress - HOLD_AT + 0.03) / 0.03))
  return t * t * (3 - 2 * t)
}

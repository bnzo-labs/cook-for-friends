import { describe, expect, it } from "vitest"
import {
  FRAME_COUNT,
  HOLD_AT,
  ease,
  fadeAmount,
  frameTime,
  framePosition,
  mediaUrl,
  scrollProgress,
} from "../frames"

describe("cake scroll frames", () => {
  it("clamps progress", () => {
    expect(scrollProgress(-50, 1000)).toBe(0)
    expect(scrollProgress(500, 1000)).toBe(0.5)
    expect(scrollProgress(5000, 1000)).toBe(1)
    expect(scrollProgress(10, 0)).toBe(0)
  })

  it("starts on the first picture and holds the last one before the end", () => {
    expect(framePosition(0)).toBe(0)
    expect(framePosition(HOLD_AT)).toBe(FRAME_COUNT - 1)
    expect(framePosition(1)).toBe(FRAME_COUNT - 1)
  })

  it("eases towards the target without overshooting", () => {
    const next = ease(0, 100, 16)
    expect(next).toBeGreaterThan(0)
    expect(next).toBeLessThan(100)
    expect(ease(10, 10, 16)).toBe(10)
  })

  it("seeks to the middle of a frame interval", () => {
    expect(frameTime(0)).toBeCloseTo(1 / 60)
  })

  it("fades only at the very end", () => {
    expect(fadeAmount(0.5)).toBe(0)
    expect(fadeAmount(1)).toBe(1)
  })

  it("builds versioned media urls", () => {
    expect(mediaUrl("tall", "webm")).toBe("/scroll/cake-v1/tall.webm")
  })
})

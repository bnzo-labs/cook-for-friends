import { describe, expect, it } from "vitest"

import {
  activeDessert,
  CHAPTER_OF,
  clamp01,
  createPanel,
  createPhases,
  dessertBlend,
  easeInOut,
  easeOutBack,
  windowed,
} from "../beats"
import { addToBox, boxCount, boxTotalCents, emptyBox, isBoxFull, removeFromBox, resizeBox } from "../box"

describe("beats", () => {
  it("clamps and windows progress", () => {
    expect(clamp01(-1)).toBe(0)
    expect(clamp01(2)).toBe(1)
    expect(windowed(0.5, 0.25, 0.75)).toBe(0.5)
    expect(windowed(0.1, 0.25, 0.75)).toBe(0)
    expect(windowed(0.9, 0.25, 0.75)).toBe(1)
    expect(windowed(0.5, 0.5, 0.5)).toBe(1)
    expect(windowed(0.4, 0.5, 0.5)).toBe(0)
  })

  it("eases stay anchored at 0 and 1", () => {
    expect(easeInOut(0)).toBe(0)
    expect(easeInOut(1)).toBe(1)
    expect(easeOutBack(0)).toBeCloseTo(0)
    expect(easeOutBack(1)).toBeCloseTo(1)
    expect(easeOutBack(0.7)).toBeGreaterThan(1) // overshoot
  })

  it("builds the cake in order", () => {
    const start = createPhases(0)
    expect(start.layers.every((l) => l < 0.01)).toBe(true)
    expect(start.frosting).toBe(0)
    const mid = createPhases(0.5)
    expect(mid.layers.every((l) => l > 0.99)).toBe(true)
    expect(mid.frosting).toBeGreaterThan(0)
    expect(mid.topper).toBe(0)
    const end = createPhases(1)
    expect(end.frosting).toBe(1)
    expect(end.piping).toBe(1)
    expect(end.topper).toBeCloseTo(1)
  })

  it("maps create progress to its three panels", () => {
    expect(createPanel(0)).toBe(0)
    expect(createPanel(0.5)).toBe(1)
    expect(createPanel(0.9)).toBe(2)
  })

  it("maps sections to chapters", () => {
    expect(CHAPTER_OF.cut).toBe("taste")
    expect(CHAPTER_OF.rewind).toBe("learn")
  })

  it("holds then morphs between desserts", () => {
    expect(dessertBlend(0, 5)).toEqual({ from: 0, to: 1, mix: 0 })
    expect(dessertBlend(1, 5)).toEqual({ from: 4, to: 4, mix: 0 })
    expect(dessertBlend(0.5, 1)).toEqual({ from: 0, to: 0, mix: 0 })
    // just before slot 1 boundary → mostly morphed into dessert 1
    const b = dessertBlend(0.249, 5)
    expect(b.from).toBe(0)
    expect(b.to).toBe(1)
    expect(b.mix).toBeGreaterThan(0.9)
    expect(activeDessert(0.249, 5)).toBe(1)
    expect(activeDessert(0.1, 5)).toBe(0)
  })
})

describe("dessert box", () => {
  const tart = { productId: 1, title: "Tart", unitCents: 700 }
  const puff = { productId: 2, title: "Puff", unitCents: 500 }

  it("adds immutably and totals", () => {
    const a = emptyBox(6)
    const b = addToBox(addToBox(a, tart), tart)
    const c = addToBox(b, puff)
    expect(a.lines).toHaveLength(0)
    expect(boxCount(c)).toBe(3)
    expect(boxTotalCents(c)).toBe(1900)
  })

  it("refuses to overfill", () => {
    let box = emptyBox(6)
    for (let i = 0; i < 6; i++) box = addToBox(box, tart)
    expect(isBoxFull(box)).toBe(true)
    expect(addToBox(box, puff)).toBe(box)
  })

  it("removes and drops empty lines", () => {
    const box = removeFromBox(addToBox(emptyBox(), puff), 2)
    expect(box.lines).toHaveLength(0)
  })

  it("trims newest units when shrinking", () => {
    let box = emptyBox(12)
    for (let i = 0; i < 5; i++) box = addToBox(box, tart)
    for (let i = 0; i < 4; i++) box = addToBox(box, puff)
    const small = resizeBox(box, 6)
    expect(boxCount(small)).toBe(6)
    expect(small.lines.find((l) => l.productId === 1)?.qty).toBe(5)
    expect(small.lines.find((l) => l.productId === 2)?.qty).toBe(1)
    expect(resizeBox(box, 12)).toEqual(box)
  })
})

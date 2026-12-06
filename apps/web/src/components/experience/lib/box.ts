/**
 * Dessert box state for the prototype. Immutable: every operation returns a
 * new box. Mock only; the real dessert checkout path is decision D2.
 */

export type BoxLine = { productId: number | string; title: string; unitCents: number; qty: number }
export type Box = { size: number; lines: readonly BoxLine[] }

export const BOX_SIZES = [6, 12] as const

export const emptyBox = (size: number = BOX_SIZES[0]): Box => ({ size, lines: [] })

export const boxCount = (box: Box): number => box.lines.reduce((n, l) => n + l.qty, 0)

export const boxTotalCents = (box: Box): number =>
  box.lines.reduce((sum, l) => sum + l.unitCents * l.qty, 0)

export const isBoxFull = (box: Box): boolean => boxCount(box) >= box.size

/** Adds one unit. No-op (same object) when the box is full. */
export function addToBox(box: Box, item: Omit<BoxLine, "qty">): Box {
  if (isBoxFull(box)) return box
  const existing = box.lines.find((l) => l.productId === item.productId)
  const lines = existing
    ? box.lines.map((l) => (l.productId === item.productId ? { ...l, qty: l.qty + 1 } : l))
    : [...box.lines, { ...item, qty: 1 }]
  return { ...box, lines }
}

/** Removes one unit; drops the line at zero. */
export function removeFromBox(box: Box, productId: BoxLine["productId"]): Box {
  const lines = box.lines
    .map((l) => (l.productId === productId ? { ...l, qty: l.qty - 1 } : l))
    .filter((l) => l.qty > 0)
  return { ...box, lines }
}

/** Changes box size, trimming the newest units if the new size is smaller. */
export function resizeBox(box: Box, size: number): Box {
  let overflow = Math.max(0, boxCount(box) - size)
  const lines = [...box.lines]
    .reverse()
    .map((l) => {
      const cut = Math.min(l.qty, overflow)
      overflow -= cut
      return { ...l, qty: l.qty - cut }
    })
    .filter((l) => l.qty > 0)
    .reverse()
  return { size, lines }
}

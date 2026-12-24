// Next rounds up to a configured candidate. From 192px through 1920px
// adjacent widths are at most 1.25x apart, so target at most 1.6 device
// pixels per CSS pixel before rounding (1.6 × 1.25 = 2).
export function photoSizes(mobile: string, breakpoints: Record<number, string>) {
  const slots = Object.entries(breakpoints).reverse()
  return [1.6, 2, 2.5, 3, 4, 5].flatMap((density) => {
    const resolution = `(max-resolution: ${density}dppx)`
    const size = (width: string) =>
      density === 1.6 ? width : `calc((${width}) * 1.6 / ${density})`
    return [
      ...slots.map(([min, width]) => `${resolution} and (min-width: ${min}px) ${size(width)}`),
      `${resolution} ${size(mobile)}`,
    ]
  }).concat(mobile).join(", ")
}

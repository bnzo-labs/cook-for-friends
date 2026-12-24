/** Browser-side photo shrinking for the cake form. The server re-encodes again; this keeps the upload small. */

export class UnreadablePhotoError extends Error {
  constructor() {
    super("Photo can't be opened")
    this.name = "UnreadablePhotoError"
  }
}

export const MAX_SIDE = 1600
const QUALITIES = [0.82, 0.7, 0.58]
const MIN_SIDE = 480

/** Scale (w, h) down so the longest side is at most `max`. Never enlarges. */
export function fitDimensions(width: number, height: number, max: number): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= max) return { width, height }
  const scale = max / longest
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Per-photo byte budget so that all photos plus form fields fit the server's 4 MiB limit. */
export function photoBudget(maxPhotos: number): number {
  const total = 4 * 1024 * 1024 - 256 * 1024
  return Math.floor(total / Math.max(1, Math.min(5, maxPhotos)))
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
}

/**
 * Decode, apply EXIF orientation, resize and re-encode as JPEG under `maxBytes`.
 * Throws UnreadablePhotoError when the browser can't decode the file (e.g. HEIC outside Safari).
 */
export async function shrinkPhoto(file: File, maxBytes: number): Promise<File> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch {
    throw new UnreadablePhotoError()
  }
  try {
    let side = MAX_SIDE
    let best: Blob | null = null
    while (side >= MIN_SIDE) {
      const { width, height } = fitDimensions(bitmap.width, bitmap.height, side)
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext("2d")
      if (!ctx) throw new UnreadablePhotoError()
      // JPEG has no alpha: paint white under transparent PNGs.
      ctx.fillStyle = "#fff"
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(bitmap, 0, 0, width, height)
      for (const quality of QUALITIES) {
        const blob = await toBlob(canvas, quality)
        if (!blob) throw new UnreadablePhotoError()
        best = blob
        if (blob.size <= maxBytes) return named(blob, file.name)
      }
      side = Math.round(side * 0.75)
    }
    if (best && best.size <= maxBytes) return named(best, file.name)
    throw new UnreadablePhotoError()
  } finally {
    bitmap.close()
  }
}

function named(blob: Blob, original: string): File {
  const base = original.replace(/\.[^.]+$/, "").slice(0, 80) || "photo"
  return new File([blob], `${base}.jpg`, { type: "image/jpeg" })
}

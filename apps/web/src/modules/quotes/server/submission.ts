import { randomUUID } from "node:crypto"
import sharp from "sharp"
import { z } from "zod"
import type { CakeFormSetting } from "@/payload-types"

const text = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(limit)
    .refine((v) => !v.includes("\0"))
const schema = z.object({
  name: text(200),
  phone: text(64),
  email: z.string().trim().email().max(254).toLowerCase(),
  eventType: text(200),
  eventTypeOther: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v.includes("\0"))
    .optional(),
  eventDate: z.string().date(),
  guests: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe()),
  idea: text(3000),
  locale: z.enum(["fr", "en"]),
})
export type Submission = z.infer<typeof schema>
export const maxBytes = 4 * 1024 * 1024

// Count the stream too. Content-Length may be missing or inaccurate.
export async function multipart(request: Request) {
  if (Number(request.headers.get("content-length")) > maxBytes) return "size"
  const reader = request.body?.getReader()
  const type = request.headers.get("content-type")
  if (!reader || !type?.startsWith("multipart/form-data")) return "invalid"
  const parts: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        return "size"
      }
      parts.push(value)
    }
    return await new Response(Buffer.concat(parts), { headers: { "content-type": type } }).formData()
  } catch {
    return "invalid"
  }
}

export function validate(
  form: FormData,
  settings: Pick<CakeFormSetting, "eventTypes" | "minNoticeDays" | "maxPhotos">,
  now = new Date(),
) {
  const parsed = schema.safeParse(Object.fromEntries(form))
  if (!parsed.success) return parsed.error.issues[0]?.path[0] === "eventDate" ? "date" : "invalid"
  const data = parsed.data
  if (!settings.eventTypes.some((t) => t.key === data.eventType)) return "invalid"
  if (data.eventType === "other" && !data.eventTypeOther) return "other"
  // Compare calendar dates, without counting 24-hour intervals across DST.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", dateStyle: "short" }).format(
    now,
  )
  if (Date.parse(data.eventDate) < Date.parse(today) + settings.minNoticeDays * 86400000) return "date"
  const files: File[] = []
  for (const [key, value] of form) {
    if (typeof value === "string") {
      if (key === "photos") return "image"
      continue
    }
    if (key !== "photos") return "image"
    if (value.name || value.size) files.push(value)
  }
  if (files.length > Math.min(5, settings.maxPhotos)) return "count"
  return { data, files }
}

export async function cleanPhoto(file: File) {
  const image = sharp(Buffer.from(await file.arrayBuffer()), {
    limitInputPixels: 40_000_000,
    failOn: "warning",
  })
  const { format } = await image.metadata()
  if (format !== "jpeg" && format !== "png" && format !== "webp") throw new Error("Unsupported image")
  // Full decode verifies content. Rotate before dropping EXIF and all other metadata.
  const data = await image
    .autoOrient()
    .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer()
  return { data, name: randomUUID() + ".webp", size: data.length, mimetype: "image/webp" }
}

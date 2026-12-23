import { createLocalReq, type Payload } from "payload"
import { getPayload } from "@/lib/payload"
import {
  clientIp,
  consumeRateLimit,
  forbiddenOrigin,
  isAllowedOrigin,
  jsonResponse,
} from "@/modules/identity"
import { photoPrefix } from "../collections/schema"
import { cleanPhoto, multipart, validate, type Submission } from "./submission"

type Photo = Awaited<ReturnType<typeof cleanPhoto>>
export async function save(payload: Payload, data: Submission, files: Photo[]) {
  const transactionID = await payload.db.beginTransaction()
  if (transactionID == null) throw new Error("Transaction unavailable")
  const keys: string[] = []
  try {
    const req = await createLocalReq({ req: { transactionID } }, payload)
    const photos: number[] = []
    for (const file of files) {
      keys.push(photoPrefix + "/" + file.name)
      const photo = await payload.create({ collection: "cake-request-photos", data: {}, file, req, depth: 0 })
      photos.push(photo.id)
    }
    const doc = await payload.create({
      collection: "cake-requests",
      data: { ...data, photos, status: "new" },
      req,
      depth: 0,
    })
    await payload.jobs.queue({ task: "cake-request-notify", input: { requestId: doc.id }, req })
    await payload.db.commitTransaction(transactionID)
  } catch (error) {
    try {
      await payload.db.rollbackTransaction(transactionID)
    } finally {
      if (keys.length) {
        const { deleteR2Object } = await import("@/lib/r2")
        const results = await Promise.allSettled(keys.map(deleteR2Object))
        if (results.some((r) => r.status === "rejected")) console.error("[quotes] photo cleanup failed")
      }
    }
    throw error
  }
}

const success = () => jsonResponse(200, { ok: true })
const invalid = (reason: string, status = 400) =>
  jsonResponse(status, { ok: false, error: { code: "VALIDATION", messageKey: "quotes.errors." + reason } })
async function limit(scope: "ip" | "email", key: string) {
  const result = await consumeRateLimit({
    scope,
    key,
    namespace: "cake-requests",
    limit: scope === "ip" ? 5 : 3,
    windowSeconds: 3600,
  })
  if (!result.allowed)
    return jsonResponse(
      429,
      { ok: false, error: { code: "RATE_LIMITED", messageKey: "quotes.errors.limited" } },
      { "retry-after": String(result.retryAfterSeconds) },
    )
}
export async function handleCakeRequest(request: Request) {
  if (!isAllowedOrigin(request)) return forbiddenOrigin()
  try {
    const payload = await getPayload()
    const settings = await payload.findGlobal({ slug: "cake-form-settings", depth: 0 })
    if (!settings.enabled) return invalid("closed", 403)
    const form = await multipart(request)
    if (typeof form === "string") return invalid(form, form === "size" ? 413 : 400)
    if (form.getAll("website").some(Boolean)) return success()
    const ip = await limit("ip", clientIp(request.headers))
    if (ip) return ip
    const parsed = validate(form, settings)
    if (typeof parsed === "string") return invalid(parsed)
    const email = await limit("email", parsed.data.email)
    if (email) return email
    const files: Photo[] = []
    try {
      for (const file of parsed.files) files.push(await cleanPhoto(file))
    } catch {
      return invalid("image")
    }
    await save(payload, parsed.data, files)
    return success()
  } catch {
    return jsonResponse(500, { ok: false, error: { code: "UPSTREAM", messageKey: "common.error_generic" } })
  }
}

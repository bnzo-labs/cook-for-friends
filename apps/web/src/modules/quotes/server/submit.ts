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
import { logFailure } from "./log"
import { detail, type Detail, cleanPhoto, multipart, validate, type Submission } from "./submission"

type Photo = Awaited<ReturnType<typeof cleanPhoto>>
export async function save(
  payload: Payload,
  data: Submission,
  files: Photo[],
  context: { requestId?: number } = {},
) {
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
    context.requestId = doc.id
    await payload.jobs.queue({ task: "cake-request-notify", input: { requestId: doc.id }, req })
    await payload.db.commitTransaction(transactionID)
  } catch (error) {
    try {
      await payload.db.rollbackTransaction(transactionID)
    } finally {
      if (keys.length) {
        const { deleteR2Object } = await import("@/lib/r2")
        const results = await Promise.allSettled(keys.map(deleteR2Object))
        for (const result of results)
          if (result.status === "rejected") logFailure("save.cleanup", result.reason, context.requestId)
      }
    }
    throw error
  }
}

const success = () => jsonResponse(200, { ok: true })
const invalid = (reason: string, status = 400, details?: Detail[]) =>
  jsonResponse(status, {
    ok: false,
    error: { code: "VALIDATION", messageKey: "quotes.errors." + reason, details },
  })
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
  const context: { requestId?: number } = {}
  let step = "settings"
  try {
    const payload = await getPayload()
    const settings = await payload.findGlobal({ slug: "cake-form-settings", depth: 0 })
    if (!settings.enabled) return invalid("closed", 403)
    step = "multipart"
    const form = await multipart(request)
    if (typeof form === "string") return invalid(form, form === "size" ? 413 : 400)
    if (form.getAll("website").some(Boolean)) return success()
    step = "limit.ip"
    const ip = await limit("ip", clientIp(request.headers))
    if (ip) return ip
    step = "validate"
    const parsed = validate(form, settings)
    if (parsed.data) {
      step = "limit.email"
      const email = await limit("email", parsed.data.email)
      if (email) return email
    }
    const files: Photo[] = []
    try {
      for (const file of parsed.files) files.push(await cleanPhoto(file))
    } catch {
      return invalid(parsed.reason || "image", 400, [...(parsed.details ?? []), detail("photos", "image")])
    }
    if (!parsed.data) return invalid(parsed.reason, 400, parsed.details)
    step = "save"
    await save(payload, parsed.data, files, context)
    return success()
  } catch (error) {
    logFailure(step, error, context.requestId)
    return jsonResponse(500, { ok: false, error: { code: "UPSTREAM", messageKey: "common.error_generic" } })
  }
}

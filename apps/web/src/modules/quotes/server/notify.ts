import type { Payload, TaskConfig } from "payload"
import { getSiteSettings } from "@/modules/catalog"
import { sendEmail, type Attachment } from "@/modules/notifications"
import { logFailure } from "./log"
import { photoPrefix } from "../collections/schema"

const spanish = new Map([
  ["birthday", "Cumpleaños"],
  ["wedding", "Boda"],
  ["baptism", "Bautizo"],
  ["other", "Otro"],
])
const spanishDate = new Intl.DateTimeFormat("es-ES", { dateStyle: "full", timeZone: "UTC" })

export function ownerEvent(key: string, date: string, types: { key: string; label: string }[]) {
  const type = types.find((row) => row.key === key)
  return {
    eventType: type ? (spanish.get(key) ?? type.label) : key,
    eventDate: spanishDate.format(new Date(date)),
  }
}

async function attachment(filename: string): Promise<Attachment> {
  const { presignR2Get } = await import("@/lib/r2")
  const { url } = await presignR2Get({ key: photoPrefix + "/" + filename, ttlSeconds: 60 })
  const response = await fetch(url, { cache: "no-store" })
  if (!response.ok) throw new Error("Photo unavailable")
  return {
    filename,
    content: Buffer.from(await response.arrayBuffer()).toString("base64"),
    contentType: "image/webp",
  }
}

export async function notify(payload: Payload, id: number) {
  const doc = await payload.findByID({
    collection: "cake-requests",
    id,
    depth: 1,
    showHiddenFields: true,
    disableErrors: true,
  })
  if (!doc || (doc.ownerSent && doc.customerSent)) return
  const { locale, email, name } = doc
  const settings = await payload.findGlobal({ slug: "cake-form-settings", locale })
  // Independent delivery markers allow partial retries. Provider keys cover a crash
  // between accepting a message and persisting its marker.
  let failed = false
  if (!doc.ownerSent) {
    try {
      const to = settings.notifyEmail || (await getSiteSettings()).contactEmail
      if (!to) throw new Error("Missing recipient")
      const { clientEnv } = await import("@/lib/env")
      const adminUrl = new URL("/admin/collections/cake-requests/" + id, clientEnv.NEXT_PUBLIC_SITE_URL).href
      const attachments = await Promise.all(
        (doc.photos ?? []).map((photo) => {
          if (typeof photo === "number" || !photo.filename) throw new Error("Missing photo")
          return attachment(photo.filename)
        }),
      )
      const result = await sendEmail({
        template: "cake-request-owner",
        locale,
        to,
        replyTo: email,
        attachments,
        data: { ...doc, ...ownerEvent(doc.eventType, doc.eventDate, settings.eventTypes), adminUrl },
        idempotencyKey: "cake-request-owner-" + id,
      })
      if (!result.ok) throw result.error
      await payload.update({ collection: "cake-requests", id, data: { ownerSent: true } })
    } catch (error) {
      logFailure("notify.owner", error, id)
      failed = true
    }
  }
  if (!doc.customerSent) {
    try {
      const result = await sendEmail({
        template: "cake-request-received",
        locale,
        to: email,
        data: { name, confirmationText: settings.confirmationText },
        idempotencyKey: "cake-request-received-" + id,
      })
      if (!result.ok) throw result.error
      await payload.update({ collection: "cake-requests", id, data: { customerSent: true } })
    } catch (error) {
      logFailure("notify.customer", error, id)
      failed = true
    }
  }
  if (failed) throw new Error("Cake request delivery incomplete")
}

export const notifyTask: TaskConfig<"cake-request-notify"> = {
  slug: "cake-request-notify",
  retries: 3,
  inputSchema: [{ name: "requestId", type: "number", required: true }],
  handler: async ({ input, req }) => {
    await notify(req.payload, input.requestId)
    return { output: {} }
  },
}

import { createLocalReq } from "payload"
import { z } from "zod"
import { refundTotal, upcoming } from "@/admin/actions/rules"
import { getPayload } from "@/lib/payload"
import { getSeatCancellationCap, getSeatSummary } from "@/modules/commerce"
import { isAllowedOrigin, isStaff, readBody } from "@/modules/identity"
import { onSeatReleased } from "@/modules/scheduling"

const count = z.number().int().nonnegative()
const schema = z.object({
  id: z.number().int().positive(),
  action: z.enum(["preview", "cancel", "email"]),
  preview: z.object({ seats: count, total: count, waiting: count }).optional(),
})
const reply = (status: number, body: unknown = null) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } })

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return reply(403)
  try {
    const payload = await getPayload()
    const { user } = await payload.auth({ headers: request.headers })
    if (!user) return reply(401)
    if (user.collection !== "users" || !isStaff(user)) return reply(403)
    const input = schema.safeParse(await readBody(request))
    if (!input.success) return reply(400)
    const { id, action, preview } = input.data
    const req = await createLocalReq({ user }, payload)
    const access = { req, overrideAccess: false, depth: 0 }
    const session = await payload.findByID({ ...access, collection: "sessions", id, disableErrors: true })
    if (!session) return reply(404)
    if (!upcoming(session.status, session.startsAt)) return reply(409)
    const entries = async () => (await payload.find({
      ...access, collection: "waitlist-entries", pagination: false,
      where: { and: [{ session: { equals: id } }, { status: { in: ["waiting", "notified"] } }] },
      select: { status: true },
    })).docs
    const before = await entries()
    if (action === "email") {
      const pending = new Set(before.filter(e => e.status === "waiting").map(e => e.id))
      const summary = await getSeatSummary(id, payload)
      if (!summary) return reply(500)
      if (!pending.size || summary.available <= 0) return reply(409)
      await onSeatReleased(id)
      const sent = (await entries()).filter(e => pending.has(e.id) && e.status === "notified").length
      return sent ? reply(200, { sent }) : reply(409)
    }

    const seats = await payload.find({
      ...access, collection: "enrollments", pagination: false, select: { order: true },
      where: { and: [{ session: { equals: id } }, { status: { equals: "confirmed" } }] },
    })
    const caps = await Promise.all(seats.docs.map(async seat => {
      const result = await getSeatCancellationCap(seat.id)
      if (!result.ok) throw new Error("Seat preview unavailable")
      return { ...result.data, order: typeof seat.order === "number" ? seat.order : seat.order.id }
    }))
    const current = { seats: caps.length, total: refundTotal(caps), waiting: before.length }
    if (action === "preview") return reply(200, current)
    if (!preview || preview.total !== current.total || preview.seats !== current.seats || preview.waiting !== current.waiting) return reply(409)
    const updated = await payload.update({
      ...access, collection: "sessions", data: { status: "cancelled" },
      where: { and: [{ id: { equals: id } }, { status: { equals: "scheduled" } }, { startsAt: { greater_than: new Date().toISOString() } }] },
    })
    if (updated.errors.length) return reply(500)
    return reply(updated.docs.length ? 200 : 409)
  } catch (error) {
    console.error("Class action failed", error instanceof Error ? error.name : "UnknownError")
    return reply(500)
  }
}

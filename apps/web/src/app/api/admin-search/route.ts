import { createLocalReq } from "payload"
import { z } from "zod"
import { search } from "@/admin/search/search-data"
import { getPayload } from "@/lib/payload"
import { isAllowedOrigin, isStaff, readBody } from "@/modules/identity"

const schema = z.object({ query: z.string().trim().min(2).max(100), lang: z.enum(["es", "en"]).default("es") })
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
    const req = await createLocalReq({ user }, payload)
    return reply(200, await search(req, input.data.query, input.data.lang))
  } catch (error) {
    console.error("Admin search failed", error instanceof Error ? error.name : "UnknownError")
    return reply(500)
  }
}

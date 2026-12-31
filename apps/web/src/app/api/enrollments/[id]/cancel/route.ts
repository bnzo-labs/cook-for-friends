import { getPayload } from "@/lib/payload"
import { forbiddenOrigin, isAllowedOrigin, isStaff, readBody } from "@/modules/identity"
import { handleCancel, handleCancelPreview } from "@/modules/scheduling"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST /api/enrollments/:id/cancel — CONTRACT §5.1. Buyer or staff, Origin check → `{ ok, data: { outcome, amount } }`. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!isAllowedOrigin(request)) return forbiddenOrigin()
  // The buyer portal sends no mode. Choosing a mode in the panel requires a staff session,
  // even if that session expired and the browser still has a buyer cookie.
  if ((await readBody(request.clone())).mode !== undefined) {
    const payload = await getPayload()
    const { user } = await payload.auth({ headers: request.headers })
    if (!user || user.collection !== "users" || !isStaff(user)) return new Response(null, { status: 403 })
  }
  return handleCancel(request, (await ctx.params).id)
}

/** GET /api/enrollments/:id/cancel — W4-07, staff only → `{ ok, data: { allowed, policy, full, retry } }` (admin preview). */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!isAllowedOrigin(request)) return forbiddenOrigin()
  return handleCancelPreview(request, (await ctx.params).id)
}

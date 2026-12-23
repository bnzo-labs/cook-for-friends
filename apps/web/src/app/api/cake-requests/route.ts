import { REST_DELETE, REST_GET, REST_PATCH } from "@payloadcms/next/routes"
import config from "@payload-config"
import { handleCakeRequest } from "@/modules/quotes"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const POST = handleCakeRequest

// This static route shadows Payload's catch-all. Preserve staff list and bulk operations.
const context = { params: Promise.resolve({ slug: ["cake-requests"] }) }
export const GET = (request: Request) => REST_GET(config)(request, context)
export const PATCH = (request: Request) => REST_PATCH(config)(request, context)
export const DELETE = (request: Request) => REST_DELETE(config)(request, context)

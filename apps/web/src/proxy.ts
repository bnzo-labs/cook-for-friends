import type { NextRequest } from "next/server"
import { isShopEnabled, isShopPath } from "./lib/shop"
import createMiddleware from "next-intl/middleware"
import { routing } from "./i18n/routing"

/**
 * Locale middleware (proxy.ts is the Next 16 rename of middleware.ts).
 * Excludes Payload admin, API routes, static files and _next internals.
 */
const localize = createMiddleware(routing)

export default function proxy(request: NextRequest) {
  if (!isShopEnabled() && isShopPath(request.nextUrl.pathname)) {
    return new Response(null, { status: 404 })
  }
  return localize(request)
}

export const config = {
  matcher: [
    // Shop slugs may contain dots, which the general matcher excludes.
    "/:locale(fr|en)/:section(products|produits|desserts|cakes|gateaux)/:path*",
    "/:section(products|produits|desserts|cakes|gateaux)/:path*",
    /*
     * Match all request paths EXCEPT:
     * - /admin (Payload admin panel — handled by Payload's own routing)
     * - /api (Payload REST API and custom route handlers)
     * - /_next (Next.js internals)
     * - /monitoring (Sentry tunnel route, W4-04)
     * - /favicon.ico, /sitemap.xml, /robots.txt and other static files
     * - Files with an extension (.png, .jpg, .css, .js, etc.)
     */
    "/((?!admin|api|_next|_vercel|monitoring|favicon\\.ico|sitemap\\.xml|robots\\.txt|.*\\..*).*)",
  ],
}

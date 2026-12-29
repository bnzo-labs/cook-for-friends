import { NextResponse, type NextRequest } from "next/server"
import { isShopEnabled, isShopPath } from "./lib/shop"
import createMiddleware from "next-intl/middleware"
import { routing } from "./i18n/routing"
import { defaultLocale, locales } from "./i18n/locales"

/**
 * Locale middleware (proxy.ts is the Next 16 rename of middleware.ts).
 * Excludes Payload admin, API routes, static files and _next internals.
 */
const localize = createMiddleware(routing)

/** A slug no CMS page is expected to have: the catch-all route finds nothing and ends in `notFound()`. */
const NOT_FOUND_SLUG = "__not-found__"

function localeOf(pathname: string) {
  return locales.find((locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)) ?? defaultLocale
}

export default function proxy(request: NextRequest) {
  if (!isShopEnabled() && isShopPath(request.nextUrl.pathname)) {
    // Same address, no redirect: the localized "not found" page, with status 404.
    const locale = localeOf(request.nextUrl.pathname)
    const target = request.nextUrl.clone()
    target.pathname = `/${locale}/${NOT_FOUND_SLUG}`
    target.search = ""
    // The rewrite skips next-intl's middleware, which normally tells the page its language.
    const headers = new Headers(request.headers)
    headers.set("X-NEXT-INTL-LOCALE", locale)
    return NextResponse.rewrite(target, { status: 404, request: { headers } })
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

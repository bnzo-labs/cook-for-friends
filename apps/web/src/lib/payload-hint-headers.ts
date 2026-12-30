import type { NextConfig } from "next"

type Rules = Awaited<ReturnType<NonNullable<NextConfig["headers"]>>>

// Only Payload admin uses the theme hint. Critical-CH makes Chrome retry
// a first navigation when the request didn't include the hint.
export function scopePayloadHints(rules: Rules): Rules {
  const hints: Rules[number]["headers"] = []
  const scoped = rules.map(rule => {
    if (rule.source !== "/:path*") return rule
    const headers = rule.headers.filter(header => {
      if (header.value !== "Sec-CH-Prefers-Color-Scheme" ||
          !["Accept-CH", "Critical-CH", "Vary"].includes(header.key)) return true
      hints.push(header)
      return false
    })
    return { ...rule, headers }
  })
  if (hints.length) {
    scoped.push({ source: "/admin", headers: hints }, { source: "/admin/:path*", headers: hints })
  }
  return scoped
}

/**
 * W5-11 (E2E job only): preloaded into `next start` via NODE_OPTIONS=--require. Redirects the
 * AWS SDK's HTTPS calls to `*.r2.cloudflarestorage.com` to the local fake (`fake-s3-server.mjs`).
 * Test-only. The original Host header and TLS server name are kept.
 */
const https = require("node:https")

// CI preloads this file on the primary server in both Stripe modes. Keep the
// original checkout origin for shop specs. Playwright starts a separate default server.
process.env.SHOP_ENABLED = "1"

const port = Number(process.env.E2E_FAKE_S3_PORT || 12113)
const original = https.request
const R2 = /\.r2\.cloudflarestorage\.com$/

function redirect(options) {
  const host = String(options.hostname || options.host || "").split(":")[0]
  if (!R2.test(host)) return null
  return {
    ...options,
    host: "127.0.0.1",
    hostname: "127.0.0.1",
    port,
    servername: host,
    headers: { ...(options.headers || {}), host: options.headers?.host ?? host },
    rejectUnauthorized: false,
  }
}

https.request = function patchedRequest(...args) {
  const [first, ...rest] = args
  if (first && typeof first === "object" && !(first instanceof URL)) {
    const patched = redirect(first)
    if (patched) return original.call(this, patched, ...rest)
  }
  return original.apply(this, args)
}

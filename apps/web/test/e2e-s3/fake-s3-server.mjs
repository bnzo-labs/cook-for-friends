/**
 * W5-11 (E2E job only): a tiny in-memory S3/R2 stand-in so the REAL upload code of the app
 * (Payload `s3Storage` -> AWS SDK) runs without a storage account. Test-only, never shipped.
 *
 *   - HTTPS :12113  S3 wire (the app's HTTPS calls to *.r2.cloudflarestorage.com are redirected
 *                   here by `s3-redirect.cjs`; self-signed cert generated at start).
 *   - HTTP  :12114  control plane for specs: GET /__e2e/health, GET /__e2e/objects
 *
 * Supports PUT, GET, HEAD and DELETE of single objects. Bytes are kept in memory.
 * Virtual-hosted style (`<bucket>.<account>.r2...`) and path style are both accepted: the object
 * key is the request path, the bucket is not part of the key. Never logs headers (no keys).
 * No dependencies.
 */
import { execFileSync } from "node:child_process"
import { createServer as createHttp } from "node:http"
import { createServer as createHttps } from "node:https"
import { mkdtempSync, readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import { join } from "node:path"

const WIRE_PORT = Number(process.env.E2E_FAKE_S3_PORT ?? 12113)
const CONTROL_PORT = Number(process.env.E2E_FAKE_S3_CONTROL_PORT ?? 12114)

/** @type {Map<string, { body: Buffer, contentType: string, etag: string, modified: Date }>} */
const objects = new Map()

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on("data", (c) => chunks.push(c))
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}

/** Decode an `aws-chunked` body (`<hex>[;ext]\r\n<data>\r\n ... 0\r\n<trailers>`). */
function decodeAwsChunked(raw) {
  const parts = []
  let pos = 0
  while (pos < raw.length) {
    const eol = raw.indexOf("\r\n", pos)
    if (eol < 0) break
    const size = parseInt(raw.subarray(pos, eol).toString("latin1").split(";")[0], 16)
    if (!Number.isFinite(size) || size === 0) break
    parts.push(raw.subarray(eol + 2, eol + 2 + size))
    pos = eol + 2 + size + 2
  }
  return Buffer.concat(parts)
}

function keyOf(url) {
  return decodeURIComponent(new URL(url, "http://s3.local").pathname)
}

function xmlError(res, status, code, message) {
  res.writeHead(status, { "content-type": "application/xml" })
  res.end(`<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${message}</Message></Error>`)
}

async function wire(req, res) {
  const key = keyOf(req.url ?? "/")
  const method = req.method ?? "GET"
  if (method === "PUT") {
    let body = await readBody(req)
    const encoding = String(req.headers["content-encoding"] ?? "")
    const sha = String(req.headers["x-amz-content-sha256"] ?? "")
    if (encoding.includes("aws-chunked") || sha.startsWith("STREAMING-")) body = decodeAwsChunked(body)
    const etag = `"${createHash("md5").update(body).digest("hex")}"`
    objects.set(key, {
      body,
      contentType: String(req.headers["content-type"] ?? "application/octet-stream"),
      etag,
      modified: new Date(),
    })
    res.writeHead(200, { etag, "content-length": "0" })
    return res.end()
  }
  if (method === "GET" || method === "HEAD") {
    const object = objects.get(key)
    if (!object) return xmlError(res, 404, "NoSuchKey", "The specified key does not exist.")
    res.writeHead(200, {
      "content-type": object.contentType,
      "content-length": String(object.body.length),
      etag: object.etag,
      "last-modified": object.modified.toUTCString(),
      "accept-ranges": "bytes",
    })
    return res.end(method === "HEAD" ? undefined : object.body)
  }
  if (method === "DELETE") {
    objects.delete(key)
    res.writeHead(204)
    return res.end()
  }
  return xmlError(res, 501, "NotImplemented", "Not supported by the e2e fake")
}

async function control(req, res) {
  const url = new URL(req.url ?? "/", "http://control.local")
  const json = (status, data) => {
    res.writeHead(status, { "content-type": "application/json" })
    res.end(JSON.stringify(data))
  }
  if (url.pathname === "/__e2e/health") return json(200, { ok: true })
  if (req.method === "GET" && url.pathname === "/__e2e/objects") {
    const prefix = url.searchParams.get("prefix") ?? ""
    const data = [...objects.entries()]
      .filter(([key]) => key.replace(/^\//, "").startsWith(prefix.replace(/^\//, "")))
      .map(([key, o]) => ({ key: key.replace(/^\//, ""), size: o.body.length, contentType: o.contentType }))
    return json(200, { data })
  }
  return json(404, { ok: false })
}

const guard = (fn) => (req, res) => {
  fn(req, res).catch((error) => {
    console.error("[fake-s3] handler failed", error instanceof Error ? error.message : error)
    if (!res.headersSent) xmlError(res, 500, "InternalError", "e2e fake S3 internal error")
  })
}

const dir = mkdtempSync(join(tmpdir(), "e2e-fake-s3-"))
execFileSync(
  "openssl",
  ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(dir, "k.pem"), "-out", join(dir, "c.pem"), "-subj", "/CN=r2.cloudflarestorage.com", "-days", "1"],
  { stdio: "ignore" },
)
const tls = { key: readFileSync(join(dir, "k.pem")), cert: readFileSync(join(dir, "c.pem")) }

createHttps(tls, guard(wire)).listen(WIRE_PORT, "127.0.0.1", () => console.log(`[fake-s3] wire https :${WIRE_PORT}`))
createHttp(guard(control)).listen(CONTROL_PORT, "127.0.0.1", () => console.log(`[fake-s3] control http :${CONTROL_PORT}`))

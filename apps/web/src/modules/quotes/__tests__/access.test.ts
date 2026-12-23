import { expect, it } from "vitest"
import type { PayloadRequest } from "payload"
import { photos, requests, settings } from "../collections/schema"

it.each([
  [null, false, false],
  [{ id: 1, collection: "customers" }, false, false],
  [{ id: 1, collection: "users", role: "staff" }, true, false],
  [{ id: 1, collection: "users", role: "admin" }, true, true],
] as const)("checks metadata, file and write permissions for %j", async (user, staff, admin) => {
  const req = { user } as PayloadRequest
  for (const config of [requests, photos]) {
    expect(await config.access?.read?.({ req })).toBe(staff)
    expect(await config.access?.create?.({ req })).toBe(false)
    expect(await config.access?.delete?.({ req })).toBe(admin)
  }
  expect(await photos.access?.read?.({ req, isReadingStaticFile: true })).toBe(staff)
  expect(await photos.access?.update?.({ req })).toBe(false)
  expect(await requests.access?.update?.({ req })).toBe(staff)
  expect(await settings.access?.update?.({ req })).toBe(admin)
})
it("starts closed and prevents file caching", () => {
  expect(settings.fields).toContainEqual(expect.objectContaining({ name: "enabled", defaultValue: false }))
  const headers = new Headers()
  if (typeof photos.upload === "object") photos.upload.modifyResponseHeaders?.({ headers })
  expect(headers.get("cache-control")).toBe("private, no-store")
})

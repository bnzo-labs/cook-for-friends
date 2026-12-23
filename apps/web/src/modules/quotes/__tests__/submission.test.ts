import sharp from "sharp"
import { it, expect } from "vitest"
import { cleanPhoto, validate, multipart, maxBytes } from "../server/submission"

const fields = {
  name: "Test",
  email: "test@example.com",
  phone: "555-0100",
  eventType: "party",
  eventDate: "2027-03-20",
  guests: "3",
  idea: "Cake",
  locale: "en",
}
const settings = {
  minNoticeDays: 7,
  maxPhotos: 1,
  eventTypes: [
    { key: "party", label: "Party" },
    { key: "other", label: "Other" },
  ],
}
const now = new Date("2027-03-14T04:59:59Z")
function form() {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}
it.each(Object.keys(fields))("requires %s", (key) => {
  const f = form()
  f.delete(key)
  expect(validate(f, settings, now).details).toContainEqual(expect.objectContaining({ path: key }))
})
it.each([
  ["eventType", "other", "other"],
  ["eventType", "birthday", "invalid"],
  ["eventDate", "2027-02-30", "date"],
  ["eventDate", "2027-03-12", "date"],
  ["eventDate", "2027-03-19", "date"],
  ["guests", "1.5", "invalid"],
  ["guests", "0", "invalid"],
  ["email", "invalid", "invalid"],
  ["locale", "es", "invalid"],
  ["idea", " ".repeat(2), "invalid"],
])("rejects %s=%s", (key, value, reason) => {
  const f = form()
  f.set(key, value)
  expect(validate(f, settings, now).reason).toBe(reason)
})
it("uses Montréal calendar days at midnight across DST", () => {
  expect(validate(form(), settings, now)).toMatchObject({ data: { guests: 3 } })
  expect(validate(form(), settings, new Date("2027-03-14T05:00:00Z")).reason).toBe("date")
})
it("applies configured and absolute limits", () => {
  const f = form()
  for (let i = 0; i < 2; i++) f.append("photos", new Blob(["x"]))
  expect(validate(f, settings, now).reason).toBe("count")
  expect(validate(f, { ...settings, maxPhotos: 2 }, now).files).toHaveLength(2)
  for (let i = 0; i < 4; i++) f.append("photos", new Blob(["x"]))
  expect(validate(f, { ...settings, maxPhotos: 10 }, now).reason).toBe("count")
  f.set("idea", "x".repeat(3001))
  expect(validate(f, settings, now).reason).toBe("invalid")
})
it("counts multipart overhead even without Content-Length", async () => {
  const f = form()
  f.set("photos", new Blob([new Uint8Array(maxBytes)]))
  const req = new Request("https://example.org", { method: "POST", body: f })
  expect(await multipart(req)).toBe("size")
  expect(await multipart(new Request(req.url, { headers: { "content-length": String(maxBytes + 1) } }))).toBe(
    "size",
  )
})
it.each(["jpeg", "png", "webp"] as const)("decodes %s and removes metadata", async (format) => {
  const data = await sharp({ create: { width: 10, height: 10, channels: 3, background: "blue" } })
    .withMetadata()
    .toFormat(format)
    .toBuffer()
  expect((await sharp(data).metadata()).exif).toBeDefined()
  const out = await cleanPhoto(new File([new Uint8Array(data)], "x.txt"))
  expect((await sharp(out.data).metadata()).exif).toBeUndefined()
})
it.each(["<svg/>", "not an image", "GIF89a", "\xff\xd8\xff"])("rejects disguised bytes", async (data) => {
  await expect(cleanPhoto(new File([data], "photo.jpg", { type: "image/jpeg" }))).rejects.toThrow()
})

it("collects independent field, notice, other and photo errors together", () => {
  const f = new FormData()
  f.set("locale", "en")
  f.set("eventType", " other ")
  f.set("eventDate", "2027-03-19")
  f.set("photos", "bad")
  const result = validate(f, settings, now)
  expect(result.reason).toBe("invalid")
  expect(result.details).toEqual(
    expect.arrayContaining([
      ...["name", "phone", "email", "guests", "idea"].map((path) => ({
        path,
        messageKey: "quotes.errors." + path,
      })),
      { path: "eventTypeOther", messageKey: "quotes.errors.other" },
      { path: "eventDate", messageKey: "quotes.errors.date" },
      { path: "photos", messageKey: "quotes.errors.image" },
    ]),
  )
  f.set("eventType", "missing")
  expect(validate(f, settings, now).details).toContainEqual({
    path: "eventType",
    messageKey: "quotes.errors.eventType",
  })
})

import { handleEndpoints, jwtSign, type Payload } from "payload"
import { beforeAll, describe, it, expect, afterEach } from "vitest"
import { getTestPayload, hasTestDb, uid, asUser } from "../../../../test/integration"
import { makeCustomer, makeStaff } from "../../../../test/fixtures"
import { buildTestTransport, setEmailTransportForTests } from "@/modules/notifications"
import { getCakeFormView, handleCakeRequest, seedCakeForm } from "../index"
import sharp from "sharp"
import { save } from "../server/submit"
import { cleanPhoto } from "../server/submission"
import { notify } from "../server/notify"

const slug = "cake-form-settings"
const collection = "cake-requests"
const email = uid() + "@example.com"
function submit(
  changes: Record<string, string> = {},
  ip = uid(),
  photos = 0,
  origin = "https://example.org",
) {
  const body = new FormData()
  const fields = {
    name: "<test>",
    phone: "555-0100",
    email,
    eventDate: "2099-04-12",
    eventType: "other",
    eventTypeOther: "Party",
    idea: "<cake>",
    locale: "en",
    guests: "10",
    ...changes,
  }
  for (const [key, value] of Object.entries(fields)) body.set(key, value)
  for (let i = 0; i < photos; i++)
    body.append("photos", new Blob(["invalid"], { type: "image/png" }), "x.png")
  return handleCakeRequest(
    new Request("https://example.org/api/cake-requests", {
      method: "POST",
      headers: { origin, "x-real-ip": ip },
      body,
    }),
  )
}
describe.skipIf(!hasTestDb)("cake requests with Postgres", { timeout: 30_000 }, () => {
  let payload: Payload
  beforeAll(async () => {
    payload = await getTestPayload()
    const initial = await payload.findGlobal({ slug })
    if (!initial.id) expect(initial.enabled).toBe(false)
    await seedCakeForm(payload)
  }, 60000)
  afterEach(() => setEmailTransportForTests(null))
  it("keeps existing settings, rejects closed, cross-origin and trap submissions without saving", async () => {
    const before = await payload.count({ collection })
    await payload.updateGlobal({ slug, data: { enabled: false } })
    try {
      await seedCakeForm(payload)
      expect(await getCakeFormView("fr")).toEqual({
        enabled: false,
        contactEmail: expect.toBeOneOf([null, expect.any(String)]),
      })
      expect((await submit()).status).toBe(403)
    } finally {
      await payload.updateGlobal({ slug, data: { enabled: true } })
    }
    expect((await submit({}, uid(), 0, "https://other.example.org")).status).toBe(403)
    expect(await (await submit({ website: "spam" })).json()).toEqual({ ok: true })
    expect(await payload.count({ collection })).toEqual(before)
  })
  it.each([
    ["name", "", "invalid"],
    ["eventType", "unknown", "invalid"],
    ["eventTypeOther", "", "other"],
    ["eventDate", "2000-01-01", "date"],
    ["eventDate", new Date().toISOString().slice(0, 10), "date"],
    ["guests", "-1", "invalid"],
    ["idea", "x".repeat(3001), "invalid"],
    ["idea", "x".repeat(4194304), "size"],
  ])("rejects invalid %s with localized key", async (key, value, reason) => {
    const response = await submit({ [key]: value })
    expect((await response.json()).error.messageKey).toBe("quotes.errors." + reason)
  })
  it("returns localized public choices and all field errors including disguised images", async () => {
    const view = await getCakeFormView("en")
    expect(view).not.toHaveProperty("notifyEmail")
    expect(view).toMatchObject({
      enabled: true,
      eventTypes: expect.arrayContaining([{ key: "birthday", label: "Birthday" }]),
    })
    const response = await submit({ phone: "", email: "invalid" }, uid(), 1)
    expect(response.status).toBe(400)
    expect((await response.json()).error.details).toEqual(
      ["phone", "email", "photos"].map((path) => ({
        path,
        messageKey: "quotes.errors." + (path === "photos" ? "image" : path),
      })),
    )
  })
  it("enforces rate and image limits", async () => {
    const ip = uid()
    for (let i = 0; i < 5; i++) expect((await submit({ name: "" }, ip)).status).toBe(400)
    expect((await submit({}, ip)).status).toBe(429)
    expect((await (await submit({}, uid(), 4)).json()).error.messageKey).toBe("quotes.errors.count")
    const address = uid() + "@example.com"
    for (let i = 0; i < 3; i++)
      expect((await (await submit({ email: address }, uid(), 1)).json()).error.messageKey).toBe(
        "quotes.errors.image",
      )
    expect((await submit({ email: address.toUpperCase() })).status).toBe(429)
  })
  it("denies anonymous and customer reads via API and file URL", async () => {
    const customer = await makeCustomer(payload)
    const { token } = await jwtSign({
      fieldsToSign: { id: customer.id, collection: "customers", sessionVersion: 0 },
      secret: payload.secret,
      tokenExpiration: 300,
    })
    const headers = new Headers({ cookie: payload.config.cookiePrefix + "-token=" + token })
    expect((await payload.auth({ headers })).user?.id).toBe(customer.id)
    for (const user of [undefined, asUser(customer, "customers")]) {
      for (const name of [collection, "cake-request-photos"] as const)
        await expect(payload.find({ collection: name, user, overrideAccess: false })).rejects.toThrow()
      const response = await handleEndpoints({
        config: payload.config,
        request: new Request("https://example.org/api/cake-request-photos/file/reference.webp", {
          headers: user ? headers : undefined,
        }),
      })
      expect([401, 403]).toContain(response.status)
    }
  })
  it("queues only an ID, delivers once, protects submitted fields and limits deletion", async () => {
    expect((await submit()).status).toBe(200)
    const {
      docs: [doc],
    } = await payload.find({ collection, where: { email: { equals: email } } })
    if (!doc) throw new Error("Request missing")
    await expect(
      payload.create({ collection, overrideAccess: false, data: { ...doc, email: uid() + "@example.com" } }),
    ).rejects.toThrow()
    const jobs = await payload.find({
      collection: "payload-jobs",
      where: { taskSlug: { equals: "cake-request-notify" } },
    })
    expect(jobs.docs.some((job) => JSON.stringify(job.input) === JSON.stringify({ requestId: doc.id }))).toBe(
      true,
    )
    const { captured, transport } = buildTestTransport()
    setEmailTransportForTests(transport)
    await notify(payload, doc.id)
    await notify(payload, doc.id)
    expect(captured).toHaveLength(2)
    const owner = captured.find((m) => m.replyTo)?.html
    expect(owner).toContain("Otro")
    expect(owner).toContain("domingo, 12 de abril de 2099")
    expect(captured).toContainEqual(expect.objectContaining({ to: "quotes@example.com", replyTo: email }))
    expect(captured).toContainEqual(expect.objectContaining({ to: email, subject: "Your cake request" }))
    const user = asUser(await makeStaff(payload, "staff"), "users")
    const opts = { collection, id: doc.id, user, overrideAccess: false } as const
    const updated = await payload.update({
      ...opts,
      data: { name: "changed", status: "quoted", internalNotes: "reviewed" },
    })
    expect(updated).toMatchObject({ name: doc.name, status: "quoted", internalNotes: "reviewed" })
    await expect(payload.delete(opts)).rejects.toThrow()
    await payload.delete({ ...opts, user: asUser(await makeStaff(payload, "admin"), "users") })
  })

  it("uses the site contact and retries only the failed confirmation", async () => {
    const site = await payload.findGlobal({ slug: "site-settings" })
    const settings = await payload.findGlobal({ slug })
    const address = uid() + "@example.com"
    try {
      await payload.updateGlobal({ slug: "site-settings", data: { contactEmail: "fallback@example.com" } })
      await payload.updateGlobal({ slug, data: { notifyEmail: null } })
      expect((await submit({ email: address, locale: "fr" })).status).toBe(200)
      const {
        docs: [doc],
      } = await payload.find({ collection, where: { email: { equals: address } } })
      if (!doc) throw new Error("Request missing")
      const { captured, transport } = buildTestTransport()
      setEmailTransportForTests(async (input) => {
        if (input.to === address) throw new Error("Temporary failure")
        return transport(input)
      })
      await expect(notify(payload, doc.id)).rejects.toThrow()
      setEmailTransportForTests(transport)
      await notify(payload, doc.id)
      expect(captured.map((m) => m.to)).toEqual(["fallback@example.com", address])
      expect(captured[1]?.subject).toContain("gâteau")
      await payload.delete({ collection, id: doc.id })
    } finally {
      await payload.updateGlobal({ slug, data: { notifyEmail: settings.notifyEmail } })
      await payload.updateGlobal({ slug: "site-settings", data: { contactEmail: site.contactEmail ?? null } })
    }
  }, 30000)

  // Only run object-store writes when the test bucket is explicitly identified.
  it.skipIf(!process.env.TEST_R2_BUCKET || process.env.TEST_R2_BUCKET !== process.env.R2_BUCKET)(
    "links private uploads, attaches the saved image and cleans up on rollback",
    async () => {
      const { presignR2Get } = await import("@/lib/r2")
      const data = await sharp({ create: { width: 8, height: 8, channels: 3, background: "green" } })
        .png()
        .toBuffer()
      const file = await cleanPhoto(new File([new Uint8Array(data)], "test.png"))
      const input = {
        name: "Test",
        phone: "555-0100",
        email: uid() + "@example.com",
        eventType: "birthday",
        eventDate: "2099-03-12",
        idea: "Cake",
        guests: 2,
        locale: "en" as const,
      }
      await save(payload, input, [file])
      const user = asUser(await makeStaff(payload, "staff"), "users")
      const {
        docs: [doc],
      } = await payload.find({
        collection,
        user,
        overrideAccess: false,
        depth: 1,
        where: { email: { equals: input.email } },
      })
      if (!doc) throw new Error("Request missing")
      try {
        expect(doc.photos?.[0]).toMatchObject({
          filename: file.name,
          url: expect.stringContaining("/api/cake-request-photos/file/"),
        })
        const { captured, transport } = buildTestTransport()
        setEmailTransportForTests(transport)
        await notify(payload, doc.id)
        expect(captured.find((m) => m.replyTo)?.attachments?.[0]?.content).toBe(file.data.toString("base64"))
      } finally {
        await payload.delete({ collection, id: doc.id })
      }
      const next = await cleanPhoto(new File([new Uint8Array(data)], "test.png"))
      await expect(save(payload, { ...input, guests: 0 }, [next])).rejects.toThrow()
      const found = await payload.count({
        collection: "cake-request-photos",
        where: { filename: { equals: next.name } },
      })
      expect(found.totalDocs).toBe(0)
      const { url } = await presignR2Get({ key: "cake-request-photos/" + next.name, ttlSeconds: 60 })
      expect((await fetch(url)).status).toBe(404)
    },
    60000,
  )
})

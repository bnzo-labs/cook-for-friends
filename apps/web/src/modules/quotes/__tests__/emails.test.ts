import { expect, it, afterEach } from "vitest"
import { buildTestTransport, sendEmail, setEmailTransportForTests } from "@/modules/notifications"

afterEach(() => setEmailTransportForTests(null))
it.each(["fr", "en"] as const)(
  "escapes text and routes the %s confirmation and Spanish notice",
  async (locale) => {
    const { captured, transport } = buildTestTransport()
    setEmailTransportForTests(transport)
    const name = "<b>Example</b>"
    const to = "test@example.com"
    const attachments = [{ filename: "cake.webp", content: "YWJj", contentType: "image/webp" }]
    await sendEmail({
      template: "cake-request-owner",
      locale,
      to: "owner@example.com",
      replyTo: to,
      attachments,
      idempotencyKey: "owner",
      data: {
        name,
        email: to,
        phone: "555-0100",
        guests: 2,
        eventDate: "2030-01-01",
        eventType: "other",
        eventTypeOther: "<party>",
        idea: "<script>",
        locale,
        adminUrl: "https://example.com/admin/collections/cake-requests/1",
      },
    })
    await sendEmail({
      template: "cake-request-received",
      locale,
      to,
      idempotencyKey: "customer",
      data: { name, confirmationText: "<thanks>" },
    })
    expect(captured).toHaveLength(2)
    expect(captured[0]).toMatchObject({
      replyTo: to,
      attachments,
      subject: expect.stringContaining("presupuesto"),
    })
    for (const value of [
      "&lt;party&gt;",
      "&lt;script&gt;",
      "555-0100",
      to,
      "2030-01-01",
      "/admin/collections/cake-requests/1",
    ])
      expect(captured[0]?.html).toContain(value)
    expect(captured[1]?.subject).toContain(locale === "fr" ? "gâteau" : "cake")
    expect(captured[1]?.html).toContain("&lt;thanks&gt;")
    for (const email of captured) expect(email.html).toContain("&lt;b&gt;Example&lt;/b&gt;")
  },
)

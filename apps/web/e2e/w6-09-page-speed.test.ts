import { expect, test } from "@playwright/test"

test("first visit to /fr has no client hint retry", async ({ page, context }) => {
  // Playwright creates a fresh context per test. Chrome's internal 307 can
  // appear only in the protocol, without a network redirect response.
  const session = await context.newCDPSession(page)
  await session.send("Network.enable")
  const retries: string[] = []
  session.on("Network.requestWillBeSent", ({ type, request, redirectResponse }) => {
    if (type === "Document" && redirectResponse?.status === 307 && redirectResponse.url === request.url) {
      retries.push(request.url)
    }
  })

  const response = await page.goto("/fr")
  expect(response?.ok()).toBe(true)
  expect(retries).toEqual([])
  expect(await response!.headerValue("critical-ch")).toBeNull()
})

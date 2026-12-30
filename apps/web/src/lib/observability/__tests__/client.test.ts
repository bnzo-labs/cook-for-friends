import { afterEach, beforeEach, expect, it, vi } from "vitest"

const sdk = {
  init: vi.fn(),
  captureException: vi.fn(),
  captureRouterTransitionStart: vi.fn(),
}
const load = vi.fn(() => sdk)

beforeEach(() => {
  vi.resetModules()
  vi.stubGlobal("window", new EventTarget())
  vi.stubGlobal("document", { readyState: "loading" })
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://key@example.org/1")
  vi.doMock("@sentry/nextjs", load)
})

afterEach(() => {
  vi.doUnmock("@sentry/nextjs")
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it("never imports the SDK without a public DSN", async () => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "")
  const client = await import("../client")
  client.startClientReporting()
  client.reportClientError(new Error())
  window.dispatchEvent(new Event("load"))
  await vi.dynamicImportSettled()
  expect(load).not.toHaveBeenCalled()
})

it("waits for load, replays early failures once with scrubbing, then forwards navigation", async () => {
  const client = await import("../client")
  client.startClientReporting()
  const error = new Error("early")
  const rejection = new Error("rejected")
  const event = Object.assign(new Event("error"), { error })
  window.dispatchEvent(event)
  client.reportClientError(error)
  client.onRouterTransitionStart("/fr", "push")
  await vi.dynamicImportSettled()
  expect(load).not.toHaveBeenCalled()

  window.dispatchEvent(new Event("load"))
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: rejection }))
  await vi.dynamicImportSettled()
  const { buildSentryOptions } = await import("../init")
  expect(sdk.init).toHaveBeenCalledWith(buildSentryOptions("client"))
  window.dispatchEvent(event)
  const boundary = new Error("boundary")
  client.reportClientError(boundary)
  expect(sdk.captureException.mock.calls).toEqual([[error], [rejection], [boundary]])
  client.onRouterTransitionStart("/en", "push")
  expect(sdk.captureRouterTransitionStart.mock.calls).toEqual([["/en", "push"]])
})

it("discards the queue and removes listeners if the chunk fails", async () => {
  vi.stubGlobal("document", { readyState: "complete" })
  const remove = vi.spyOn(window, "removeEventListener")
  load.mockImplementationOnce(() => { throw new Error("blocked") })
  const client = await import("../client")
  client.startClientReporting()
  await vi.dynamicImportSettled()
  expect(remove).toHaveBeenCalledTimes(2)
  client.reportClientError(new Error())
  client.onRouterTransitionStart("/en", "push")
  expect(sdk.init).not.toHaveBeenCalled()
})

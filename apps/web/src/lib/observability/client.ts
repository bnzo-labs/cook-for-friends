import { buildSentryOptions } from "./init"

type SDK = typeof import("@sentry/nextjs")
let capture: SDK["captureException"] | undefined
let transition: SDK["captureRouterTransitionStart"] | undefined
let pending: unknown[] | undefined

export function reportClientError(error: unknown) {
  if (capture) capture(error)
  else if (pending && pending.length < 10 && !pending.includes(error)) pending.push(error)
}

export function onRouterTransitionStart(...args: Parameters<SDK["captureRouterTransitionStart"]>) {
  transition?.(...args)
}

export function startClientReporting() {
  const options = buildSentryOptions("client")
  if (!options || pending || capture || typeof window === "undefined") return

  pending = []
  const onError = (event: ErrorEvent) => reportClientError(event.error ?? event.message)
  const onRejection = (event: PromiseRejectionEvent) => reportClientError(event.reason)
  window.addEventListener("error", onError)
  window.addEventListener("unhandledrejection", onRejection)

  async function load() {
    try {
      const { init, captureException, captureRouterTransitionStart } = await import("@sentry/nextjs")
      init(options!)
      capture = captureException
      transition = captureRouterTransitionStart
      for (const error of pending ?? []) capture(error)
    } catch {
      // Reporting is optional even when the SDK chunk is blocked.
    } finally {
      pending = undefined
      window.removeEventListener("error", onError)
      window.removeEventListener("unhandledrejection", onRejection)
    }
  }

  if (document.readyState === "complete") void load()
  else window.addEventListener("load", load, { once: true })
}

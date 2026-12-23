import { expect, it, vi } from "vitest"
import { logFailure } from "../server/log"

it("logs only the step, request ID and error classification", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  try {
    logFailure("notify.owner", { code: "UPSTREAM", message: "private", filename: "private" }, 42)
    logFailure("save", new TypeError("private"))
    expect(log.mock.calls).toEqual([
      [
        JSON.stringify({
          module: "quotes",
          step: "notify.owner",
          requestId: 42,
          errorName: "Error",
          errorCode: "UPSTREAM",
        }),
      ],
      [JSON.stringify({ module: "quotes", step: "save", errorName: "TypeError" })],
    ])
  } finally {
    log.mockRestore()
  }
})

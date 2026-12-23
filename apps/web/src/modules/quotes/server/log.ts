// Never serialize exceptions or provider messages. They can contain private data.
const knownCodes = new Set(["VALIDATION", "UPSTREAM", "ECONNRESET", "ETIMEDOUT", "ECONNREFUSED"])
export function logFailure(step: string, error: unknown, requestId?: number) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined
  const errorName = error instanceof Error && /^[A-Za-z]+Error$/.test(error.name) ? error.name : "Error"
  const errorCode = typeof code === "string" && knownCodes.has(code) ? code : undefined
  console.error(JSON.stringify({ module: "quotes", step, requestId, errorName, errorCode }))
}

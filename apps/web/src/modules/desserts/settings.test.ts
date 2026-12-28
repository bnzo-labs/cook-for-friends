import { expect, it } from "vitest"
import { notificationEmail } from "./notification-email"
import { settingsWarnings } from "./warnings"

it("prefers the order inbox, then site contact, and requires one", () => {
  expect(notificationEmail("orders@example.org", "site@example.org")).toBe("orders@example.org")
  expect(notificationEmail(" ", "site@example.org")).toBe("site@example.org")
  expect(notificationEmail("", null)).toBeNull()
})

it.each(["", "  ", "Adresse à confirmer", "Address to be confirmed"])("warns about address %s in either locale", pickupAddress => {
  for (const locale of ["fr", "en"] as const) {
    expect(settingsWarnings({ pickupAddress }, locale, "es")).toEqual([expect.stringContaining(locale.toUpperCase())])
  }
})

it("identifies missing window names by method, key and language", () => {
  expect(settingsWarnings({
    pickupAddress: "123 Main",
    pickupWindows: [{ key: "early", label: " " }],
    deliveryWindows: [{ key: "late" }, { key: "other", label: "Afternoon" }],
  }, "fr", "en")).toEqual([expect.stringMatching(/pickup.*early.*FR/), expect.stringMatching(/delivery.*late.*FR/)])
})

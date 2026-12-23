import { it, expect } from "vitest"
import { publicView } from "../server/view"
import { ownerEvent } from "../server/notify"

it("excludes private settings and row IDs, and hides all form content while closed", () => {
  const contactEmail = "site@example.com"
  const fields = { minNoticeDays: 6, maxPhotos: 2, intro: "Welcome", confirmationText: "Thanks" }
  const settings = {
    ...fields,
    id: 1,
    notifyEmail: "private@example.com",
    eventTypes: [{ id: "row", key: "party", label: "Party" }],
  }
  expect(publicView(settings, contactEmail)).toStrictEqual({ enabled: false, contactEmail })
  expect(publicView({ ...settings, enabled: true }, contactEmail)).toStrictEqual({
    ...fields,
    enabled: true,
    contactEmail,
    eventTypes: [{ key: "party", label: "Party" }],
  })
})

it.each([
  ["birthday", "Cumpleaños"],
  ["wedding", "Boda"],
  ["baptism", "Bautizo"],
  ["other", "Otro"],
  ["party", "Fête"],
  ["removed", "removed"],
])("formats %s and the calendar day for the owner", (key, eventType) => {
  const types = key === "removed" ? [] : [{ key, label: "Fête" }]
  expect(ownerEvent(key, "2027-01-16", types)).toEqual({
    eventType,
    eventDate: "sábado, 16 de enero de 2027",
  })
})

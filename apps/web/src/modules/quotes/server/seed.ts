import type { Payload } from "payload"
import fr from "@/i18n/messages/fr.json"
import en from "@/i18n/messages/en.json"

export async function seedCakeForm(payload: Payload) {
  if (!process.env.TEST_DATABASE_URL || process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL) return
  const slug = "cake-form-settings"
  if ((await payload.findGlobal({ slug })).id) return
  const saved = await payload.updateGlobal({
    slug,
    locale: "fr",
    data: {
      enabled: true,
      notifyEmail: "quotes@example.com",
      eventTypes: Object.entries(fr.quotes.events).map(([key, label]) => ({ key, label })),
      intro: fr.quotes.intro,
      confirmationText: fr.quotes.confirmation,
      minNoticeDays: 7,
      maxPhotos: 3,
    },
  })
  const labels: Record<string, string> = en.quotes.events
  await payload.updateGlobal({
    slug,
    locale: "en",
    data: {
      eventTypes: saved.eventTypes.map((row) => ({ ...row, label: labels[row.key] ?? row.label })),
      intro: en.quotes.intro,
      confirmationText: en.quotes.confirmation,
    },
  })
}

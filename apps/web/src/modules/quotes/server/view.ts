import { getPayload } from "@/lib/payload"
import { getSiteSettings } from "@/modules/catalog"
import type { CakeFormSetting } from "@/payload-types"

export function publicView(settings: CakeFormSetting, contactEmail: string | null) {
  if (!settings.enabled) return { enabled: false, contactEmail } as const
  const { eventTypes, minNoticeDays, maxPhotos, intro, confirmationText } = settings
  return {
    enabled: true,
    contactEmail,
    eventTypes: eventTypes.map(({ key, label }) => ({ key, label })),
    minNoticeDays,
    maxPhotos,
    intro: intro ?? null,
    confirmationText,
  } as const
}

export async function getCakeFormView(locale: "fr" | "en") {
  const payload = await getPayload()
  const [settings, site] = await Promise.all([
    payload.findGlobal({ slug: "cake-form-settings", locale, depth: 0 }),
    getSiteSettings(),
  ])
  return publicView(settings, site.contactEmail)
}

import type { UIFieldServerProps } from "payload"
import { settingsWarnings } from "./warnings"

export async function SettingsWarnings({ req, i18n }: UIFieldServerProps) {
  const warnings = await Promise.all((["fr", "en"] as const).map(async (locale) => {
    const settings = await req.payload.findGlobal({
      slug: "dessert-settings", locale, fallbackLocale: false, depth: 0, user: req.user, overrideAccess: false,
    })
    return settingsWarnings(settings, locale, i18n.language)
  }))
  const items = warnings.flat()
  if (!items.length) return null
  return (
    <ul role="status" data-settings-warnings style={{
      background: "var(--theme-warning-100)", borderLeft: "4px solid var(--theme-warning-600)",
      padding: "1rem 2rem", overflowWrap: "anywhere",
    }}>
      {items.map((warning) => <li key={warning}>{warning}</li>)}
    </ul>
  )
}

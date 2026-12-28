type LocalSettings = {
  pickupAddress?: string | null
  pickupWindows?: { key: string; label?: string | null }[]
  deliveryWindows?: { key: string; label?: string | null }[]
}

export function settingsWarnings(settings: LocalSettings, locale: "fr" | "en", language: string) {
  const lang = language === "en" || language === "es" ? language : "fr"
  const code = locale.toUpperCase()
  const warnings: string[] = []
  const address = settings.pickupAddress?.trim()
  if (!address || ["Adresse à confirmer", "Address to be confirmed"].includes(address)) {
    warnings.push({
      fr: `Adresse de cueillette à confirmer (${code})`,
      en: `Confirm the pickup address (${code})`,
      es: `Confirma la dirección de recogida (${code})`,
    }[lang])
  }
  for (const method of ["pickup", "delivery"] as const) {
    const pickup = method === "pickup"
    for (const row of settings[pickup ? "pickupWindows" : "deliveryWindows"] ?? []) {
      if (!row.label?.trim()) warnings.push({
        fr: `Nom manquant pour le créneau de ${pickup ? "cueillette" : "livraison"} « ${row.key} » (${code})`,
        en: `Missing name for ${method} window “${row.key}” (${code})`,
        es: `Falta el nombre de la franja de ${pickup ? "recogida" : "entrega"} «${row.key}» (${code})`,
      }[lang])
    }
  }
  return warnings
}

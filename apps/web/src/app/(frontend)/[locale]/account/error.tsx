"use client"

import { useTranslations } from "next-intl"

export default function AccountError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("portal.error")
  return (
    <div role="alert" className="acc-empty">
      <h1 className="acc-title">{t("title")}</h1>
      <p className="acc-line acc-quiet">{t("body")}</p>
      <button type="button" className="cls-cta" onClick={reset}>
        {t("retry")}
      </button>
    </div>
  )
}

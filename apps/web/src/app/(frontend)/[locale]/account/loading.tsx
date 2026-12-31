"use client"

import { useTranslations } from "next-intl"

/** While a page loads: the menu stays, the body says so in plain words. */
export default function AccountLoading() {
  const t = useTranslations("portal")
  return (
    <p role="status" className="acc-line acc-quiet">
      {t("loading")}
    </p>
  )
}

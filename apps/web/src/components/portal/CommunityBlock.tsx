import { getTranslations } from "next-intl/server"

import type { Locale } from "@/modules/_shared"

export interface CommunityBlockProps {
  /** Already validated http(s) URL; the caller renders nothing when unset. */
  url: string
  locale: Locale
}

/** One quiet line with the community link. Shown only while the link is set. */
export async function CommunityBlock({ url, locale }: CommunityBlockProps) {
  const t = await getTranslations({ locale, namespace: "portal.community" })
  return (
    <p data-community className="acc-community">
      <a href={url} target="_blank" rel="noopener noreferrer" className="acc-quiet-link">
        {t("link")}
        <span className="sr-only"> {t("new_tab")}</span>
      </a>
    </p>
  )
}

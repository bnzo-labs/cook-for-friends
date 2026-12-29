import { isShopEnabled } from "@/lib/shop"
import { connection } from "next/server"
import { getTranslations } from "next-intl/server"
import { assertLocale } from "@/i18n/locale"
import { HeaderBar } from "./HeaderBar"
import { hasPublishedOnlineCourse } from "./online-courses"

export async function SiteHeader({ locale }: { locale: string }) {
  await connection()
  const shop = isShopEnabled()
  const [t, online] = await Promise.all([
    getTranslations({ locale, namespace: "layout" }),
    hasPublishedOnlineCourse(assertLocale(locale)),
  ])

  return (
    <HeaderBar
      shop={shop}
      online={online}
      labels={{ brandHome: t("brand_home"), mainNav: t("main_nav_label") }}
    />
  )
}

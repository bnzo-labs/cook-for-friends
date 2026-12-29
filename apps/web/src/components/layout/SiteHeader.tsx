import { isShopEnabled } from "@/lib/shop"
import { connection } from "next/server"
import { getTranslations } from "next-intl/server"
import { Container } from "./Container"
import { Logo } from "./Logo"
import { LocaleSwitcher } from "./LocaleSwitcher"
import { MobileNav } from "./MobileNav"
import { NavLinks } from "./NavLinks"

export async function SiteHeader({ locale }: { locale: string }) {
  await connection()
  const shop = isShopEnabled()
  const t = await getTranslations({ locale, namespace: "layout" })

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg">
      <Container className="flex h-(--header-height) items-center justify-between gap-6">
        <Logo label={t("brand_home")} />
        <div className="flex items-center gap-4 md:gap-10">
          <nav aria-label={t("main_nav_label")} className="hidden md:block">
            <NavLinks shop={shop} />
          </nav>
          <LocaleSwitcher className="hidden md:block" />
          <MobileNav shop={shop} />
        </div>
      </Container>
    </header>
  )
}

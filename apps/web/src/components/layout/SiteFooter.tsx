import { isShopEnabled } from "@/lib/shop"
import { connection } from "next/server"
import Image from "next/image"
import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { Container } from "./Container"
import { LocaleSwitcher } from "./LocaleSwitcher"
import { navItems } from "./nav-items"

export async function SiteFooter({ locale }: { locale: string }) {
  await connection()
  const shop = isShopEnabled()
  const t = await getTranslations({ locale, namespace: "layout" })
  const year = new Date().getFullYear()

  return (
    <footer aria-label={t("footer.label")} className="mt-auto border-t border-border bg-surface-muted">
      <Container className="grid gap-12 py-12 md:grid-cols-[1.6fr_1fr] md:gap-16 md:py-16">
        <div className="flex flex-col gap-4">
          <Image
            src="/brand/logo-horizontal-color.png"
            alt={t("brand")}
            width={192}
            height={84}
            className="h-20 w-auto self-start"
          />
          <p className="max-w-[40ch] text-fg-muted">{t("footer.tagline")}</p>
          <p className="text-sm text-fg-muted">{t("footer.place")}</p>
        </div>
        <div className="flex flex-col gap-8 sm:flex-row sm:gap-16 md:justify-end">
          <nav aria-label={t("footer.nav_label")}>
            <p className="mb-3 text-sm font-semibold text-fg-muted">
              {t("footer.explore")}
            </p>
            <ul className="flex flex-col gap-2">
              {navItems(shop).map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="rounded-sm text-fg transition-colors duration-(--duration-fast) hover:text-primary"
                  >
                    {t(`nav.${item.labelKey}`)}
                  </Link>
                </li>
              ))}
              {shop && (
                <>
                  <li>
                    <Link
                      href="/desserts"
                      className="rounded-sm text-fg transition-colors duration-(--duration-fast) hover:text-primary"
                    >
                      {t("footer.desserts")}
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/cakes/quote"
                      className="rounded-sm text-fg transition-colors duration-(--duration-fast) hover:text-primary"
                    >
                      {t("footer.cake_quote")}
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </nav>
          <div>
            <p className="mb-3 text-sm font-semibold text-fg-muted">
              {t("locale.label")}
            </p>
            <LocaleSwitcher label={t("footer.locale_label")} />
          </div>
        </div>
      </Container>
      <div className="border-t border-border">
        <Container className="py-4 text-sm text-fg-muted">{t("footer.rights", { year })}</Container>
      </div>
    </footer>
  )
}

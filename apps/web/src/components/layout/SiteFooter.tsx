import { getPrivacyPageHref } from "@/modules/catalog"
import { isShopEnabled } from "@/lib/shop"
import { connection } from "next/server"
import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { assertLocale } from "@/i18n/locale"
import { LocaleSwitcher } from "./LocaleSwitcher"
import { CONTACT_ID } from "./nav-items"
import { hasPublishedOnlineCourse } from "./online-courses"
import "./footer.css"

export async function SiteFooter({ locale }: { locale: string }) {
  await connection()
  const shop = isShopEnabled()
  const language = assertLocale(locale)
  const [t, tNav, online, privacyHref] = await Promise.all([
    getTranslations({ locale, namespace: "layout" }),
    getTranslations({ locale, namespace: "layout.nav" }),
    hasPublishedOnlineCourse(language),
    getPrivacyPageHref(language),
  ])
  const email = t("footer.email")

  return (
    <footer id={CONTACT_ID} aria-label={t("footer.label")} className="site-footer mt-auto">
      <div className="site-footer-head">
        <h2>{t("footer.question")}</h2>
        <p>{t("footer.question_text")}</p>
      </div>
      <div className="site-footer-address">
        <a className="site-footer-mail" href={`mailto:${email}`}>
          {email}
        </a>
      </div>
      <div className="site-footer-nav">
        <nav aria-label={t("footer.nav_label")} className="site-footer-links">
          <Link href="/courses">{tNav("courses")}</Link>
          {online ? <Link href={{ pathname: "/courses", query: { format: "online" } }}>{tNav("online")}</Link> : null}
          {shop ? (
            <>
              <Link href="/products">{tNav("products")}</Link>
              <Link href="/desserts">{t("footer.desserts")}</Link>
              <Link href="/cakes/quote">{t("footer.cake_quote")}</Link>
            </>
          ) : null}
          {privacyHref ? <a href={privacyHref}>{t("footer.privacy")}</a> : null}
        </nav>
        <LocaleSwitcher label={t("footer.locale_label")} />
      </div>
    </footer>
  )
}

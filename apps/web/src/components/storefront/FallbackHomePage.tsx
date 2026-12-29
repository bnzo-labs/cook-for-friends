import { HomeView } from "@/components/storefront/home/HomeView"
import type { HomeClasses } from "@/components/storefront/home/load-classes"
import type { Locale } from "@/i18n/locales"

interface FallbackHomePageProps {
  locale: Locale
  classes: HomeClasses
}

/**
 * Home page rendered when the CMS "home" / "accueil" page doc is absent
 * (e.g. fresh staging env with no seeded content).
 *
 * Returns HTTP 200 so the route is reachable even without seed content.
 * It is the real home: the opening with the approved text and the live class list.
 */
export function FallbackHomePage({ locale, classes }: FallbackHomePageProps) {
  return <HomeView locale={locale} blocks={[]} classes={classes} />
}

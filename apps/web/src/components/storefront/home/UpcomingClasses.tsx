import { getTranslations } from "next-intl/server"
import { ClientMessages } from "@/i18n/ClientMessages"
import { Link } from "@/i18n/navigation"
import { ClassList } from "@/components/storefront/classes/ClassList"
import { toRowData } from "@/components/storefront/classes/build-rows"
import { loadSheetContext } from "@/components/storefront/classes/load-sheet-context"
import "@/components/storefront/classes/classes.css"
import type { Locale } from "@/modules/_shared"
import { CLASSES_ANCHOR } from "./HomeOpening"
import { classPrice } from "./format"
import { HOME_CLASS_LIMIT } from "./upcoming-classes"
import type { HomeClasses } from "./load-classes"

function Chevron() {
  return (
    <svg className="home-chev" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function OnlineList({ online, locale, label }: { online: HomeClasses["online"]; locale: Locale; label: string }) {
  if (online.length === 0) return null
  return (
    <ul className="home-list home-online" aria-label={label}>
      {online.map((course) => (
        <li key={String(course.id)} className="home-course online">
          <Link href={{ pathname: "/courses/[slug]", params: { slug: course.slug } }} className="home-row">
            <span className="home-date">{label}</span>
            <span className="home-name">{course.title}</span>
            <span className="home-price">{classPrice(course.price, locale)}</span>
            <Chevron />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/**
 * "Upcoming classes": a list by date with the booking sheet beside it (from 1080px) or under the chosen row.
 * Each row is a link: to its booking (/cart?session=<id>), or to the course page when full.
 * Published online courses sit under the dated ones.
 */
export async function UpcomingClasses({ locale, classes }: { locale: Locale; classes: HomeClasses }) {
  const [t, context] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.home" }),
    loadSheetContext(locale),
  ])
  const { rows, total, online } = classes

  return (
    <section className="home-classes" id={CLASSES_ANCHOR} aria-labelledby="home-classes-title">
      <div className="home-head">
        <h2 id="home-classes-title">{t("classes_title")}</h2>
      </div>

      {rows.length === 0 ? (
        <p className="home-empty">{t("classes_empty")}</p>
      ) : (
        <ClientMessages locale={locale} scope="classSheet">
          <ClassList
            locale={locale}
            rows={toRowData(rows, locale)}
            label={t("classes_title")}
            maxSeatsPerPurchase={context.maxSeatsPerPurchase}
            holdMinutes={context.holdMinutes}
            taxNote={context.taxNote}
            defaultEmail={context.defaultEmail}
          >
            {total > HOME_CLASS_LIMIT ? (
              <Link href="/courses" className="home-more">
                {t("see_all")}
              </Link>
            ) : null}
            <OnlineList online={online} locale={locale} label={t("online")} />
          </ClassList>
        </ClientMessages>
      )}

      {rows.length === 0 ? <OnlineList online={online} locale={locale} label={t("online")} /> : null}
    </section>
  )
}

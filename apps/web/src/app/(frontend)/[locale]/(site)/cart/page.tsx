import { ClientMessages } from "@/i18n/ClientMessages"
import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { assertLocale } from "@/i18n/locale"
import { getCourseCommerceRecord, getSessionView, getSiteSettings } from "@/modules/catalog"
import { getAvailableSeats } from "@/modules/commerce"
import { BookingForm } from "@/components/storefront/booking/BookingForm"
import { placesLimit } from "@/components/storefront/booking/booking-state"
import { Container } from "@/components/layout"
import { classPrice } from "@/components/storefront/home/format"
import { longDay, placeLine, timeRange, type ClassPlace } from "@/components/storefront/classes/class-rows"
import type { Locale } from "@/modules/_shared"
import type { Metadata } from "next"
import "@/components/storefront/classes/classes.css"

export const dynamic = "force-dynamic"

type SearchParams = Record<string, string | string[] | undefined>
const ID_RE = /^[1-9]\d{0,15}$/

function idParam(value: string | string[] | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value
  return v && ID_RE.test(v) ? v : null
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const locale = assertLocale((await params).locale)
  const t = await getTranslations({ locale, namespace: "storefront.booking" })
  return { title: t("cart_meta_title"), robots: { index: false, follow: false } }
}

type Selection = {
  courseId: number
  sessionId: number | null
  title: string
  priceCents: number
  startsAt: string | null
  endsAt: string | null
  place: ClassPlace | null
  available: number
  online: boolean
}

/** The class or course in the address, or null when it is unknown, past, cancelled or not bookable. */
async function loadSelection(sp: SearchParams, locale: Locale): Promise<Selection | null> {
  const sessionId = idParam(sp.session)
  const courseId = idParam(sp.course)
  if (sessionId) {
    const view = await getSessionView(sessionId, locale)
    if (!view || view.status !== "scheduled" || new Date(view.startsAt) <= new Date()) return null
    const record = await getCourseCommerceRecord(view.courseId)
    if (!record || record.status !== "published" || record.format !== "in_person") return null
    return {
      courseId: Number(view.courseId),
      sessionId: Number(view.id),
      title: view.courseTitle,
      priceCents: record.price,
      startsAt: view.startsAt,
      endsAt: view.endsAt,
      place: view.location,
      available: await getAvailableSeats(view.id),
      online: false,
    }
  }
  if (courseId) {
    const record = await getCourseCommerceRecord(courseId)
    if (!record || record.status !== "published" || record.format !== "online") return null
    return {
      courseId: Number(record.id),
      sessionId: null,
      title: record.title[locale] || record.title.fr,
      priceCents: record.price,
      startsAt: null,
      endsAt: null,
      place: null,
      available: 1,
      online: true,
    }
  }
  return null
}

export default async function CartPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<SearchParams>
}) {
  const locale = assertLocale((await params).locale)
  const sp = await searchParams
  const [t, tl, tsh, settings, selection] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.booking" }),
    getTranslations({ locale, namespace: "layout" }),
    getTranslations({ locale, namespace: "storefront.sheet" }),
    getSiteSettings(),
    loadSelection(sp, locale),
  ])

  if (!selection) {
    return (
      <Container className="cls-section cls-page">
        <div className="cls-empty-state">
          <h1 className="cls-title">{t("empty_title")}</h1>
          <p className="cls-lead">{t("empty_body")}</p>
          <Link href="/courses" className="cls-cta">
            {t("browse_courses")}
          </Link>
        </div>
      </Container>
    )
  }

  const maxQuantity = selection.online ? 1 : Math.max(1, placesLimit(settings.maxSeatsPerPurchase, selection.available))
  const rawQty = Number(Array.isArray(sp.qty) ? sp.qty[0] : sp.qty)
  const initialQuantity = Number.isInteger(rawQty) && rawQty >= 1 ? Math.min(rawQty, maxQuantity) : 1
  const taxNote = settings.chargeTaxes ? t("taxes_on") : ""
  const money = classPrice({ amount: selection.priceCents, currency: "cad" }, locale)
  const place = selection.place ? placeLine(selection.place) : ""

  return (
    <Container className="cls-section cls-page">
      <h1 className="cls-title">{t("cart_heading")}</h1>
      <div className="cls-cart">
        <section aria-labelledby="summary-heading" className="cls-summary">
          <h2 id="summary-heading" className="sr-only">
            {t("summary_heading")}
          </h2>
          <p className="cls-summary-title">{selection.title}</p>
          {selection.startsAt && selection.endsAt ? (
            <p data-summary-when>
              {longDay(selection.startsAt, locale)}, {timeRange(selection.startsAt, selection.endsAt, locale)}
            </p>
          ) : (
            <p>{t("online_access")}</p>
          )}
          {place ? (
            <p data-summary-place>
              {place}
              {selection.place?.mapsUrl ? (
                <>
                  {" · "}
                  <a href={selection.place.mapsUrl} target="_blank" rel="noopener noreferrer">
                    {tsh("map")}
                    <span className="sr-only"> {tsh("new_tab")}</span>
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
          <p className="cls-quiet">{selection.online ? money : t("per_place", { price: money })}</p>
        </section>
        <div className="cls-panel">
          <noscript>
            <p className="cls-banner error" data-needs-js>
              {t("needs_js", { email: tl("footer.email") })}
            </p>
          </noscript>
          <ClientMessages locale={locale} scope="cart">
            <BookingForm
              locale={locale}
              courseId={selection.courseId}
              sessionId={selection.sessionId}
              initialQuantity={initialQuantity}
              maxQuantity={maxQuantity}
              soldOut={selection.available <= 0}
              unitPriceCents={selection.priceCents}
              holdMinutes={settings.holdMinutes}
              currencyLocale={locale === "fr" ? "fr-CA" : "en-CA"}
              taxNote={taxNote}
              syncUrl
            />
          </ClientMessages>
        </div>
      </div>
    </Container>
  )
}

import Image from "next/image"
import { Link } from "@/i18n/navigation"
import { HomeFilm } from "./HomeFilm"
import "./home.css"

export interface HomeOpeningProps {
  heading: string
  text: string | null
  ctaLabel: string | null
  ctaHref: string | null
  imageAlt: string
  /** Names of the film's button: what it will do next. */
  filmPauseLabel: string
  filmPlayLabel: string
}

/** The anchor of the class list; the default button leads here. */
export const CLASSES_ANCHOR = "classes"

/** Headlines past these lengths get smaller type so the words stay off the cake. */
export function headingLength(heading: string): "long" | "longer" | undefined {
  const longest = heading.trim().length
  if (longest > 80) return "longer"
  if (longest > 44) return "long"
  return undefined
}

function isInternal(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//")
}

function CtaLink({ href, children }: { href: string; children: React.ReactNode }) {
  if (isInternal(href)) {
    return (
      <Link href={href as never} className="home-cta">
        {children}
      </Link>
    )
  }
  return (
    <a href={href} className="home-cta">
      {children}
    </a>
  )
}

/**
 * The opening: film and photo fill the first screen, headline, one sentence and one button on top.
 * The film's first frame is what people see first, so it is the priority image. The finished photo
 * shows only when the film ends, so it loads after it. The film starts after hydration. Text arrives as props (CMS hero block or the approved default).
 */
export function HomeOpening({ heading, text, ctaLabel, ctaHref, imageAlt, filmPauseLabel, filmPlayLabel }: HomeOpeningProps) {
  // Both pictures share one URL (same width, same sizes), so the browser fetches the photo once.
  // Past 1440px wide the photo can reach 121% of the screen (home.css, --photo).
  const sizes = "(orientation: portrait) 240vw, (min-width: 1441px) max(121vw, 179vh), max(100vw, 179vh)"
  return (
    <section
      className="home-hero"
      data-home-hero=""
      data-length={headingLength(heading)}
      aria-labelledby="home-heading"
    >
      <noscript>
        <style>{".home-film,.home-first{display:none}.home-hero .home-photo{opacity:1!important}"}</style>
      </noscript>
      <div className="home-copy">
        <h1 id="home-heading">{heading}</h1>
        {text ? <p>{text}</p> : null}
        {ctaLabel && ctaHref ? <CtaLink href={ctaHref}>{ctaLabel}</CtaLink> : null}
      </div>
      <div className="home-stage">
        <div className="home-backdrop" aria-hidden="true">
          <Image src="/home/finished.jpg" alt="" width={2720} height={1530} sizes={sizes} loading="eager" fetchPriority="low" />
        </div>
        <div className="home-frame">
          <div className="home-media">
            <Image
              className="home-photo"
              src="/home/finished.jpg"
              alt={imageAlt}
              width={2720}
              height={1530}
              sizes={sizes}
              loading="eager"
              fetchPriority="low"
            />
            {/* On screen only until the film moves, so a lighter size than the photo's is enough. */}
            <Image
              className="home-first"
              src="/home/film-start.jpg"
              alt=""
              width={1920}
              height={1080}
              sizes="(orientation: portrait) 130vw, 100vw"
              priority
              fetchPriority="high"
            />
            <HomeFilm pauseLabel={filmPauseLabel} playLabel={filmPlayLabel} />
          </div>
        </div>
      </div>
    </section>
  )
}

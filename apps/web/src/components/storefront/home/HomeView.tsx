import { getTranslations } from "next-intl/server"
import { BlockRenderer } from "@/components/storefront/blocks/BlockRenderer"
import type { Locale } from "@/modules/_shared"
import type { Page } from "@/payload-types"
import { CLASSES_ANCHOR, HomeOpening } from "./HomeOpening"
import { UpcomingClasses } from "./UpcomingClasses"
import type { HomeClasses } from "./load-classes"

type Block = NonNullable<Page["layout"]>[number]

function clean(value: string | null | undefined): string | null {
  const v = value?.trim()
  return v ? v : null
}

/**
 * The home page: opening, upcoming classes, then every other CMS block in page order.
 * The opening's words come from the first hero block of the CMS page. Without one, the approved text shows.
 * The hero block's image field is not used here: the opening is the approved film and photo.
 */
export async function HomeView({ locale, blocks, classes }: { locale: Locale; blocks: Block[]; classes: HomeClasses }) {
  const t = await getTranslations({ locale, namespace: "storefront.home" })

  const heroIndex = blocks.findIndex((b) => b.blockType === "hero")
  const first = blocks[heroIndex]
  const hero = first?.blockType === "hero" ? first : null
  const rest = blocks.filter((_, i) => i !== heroIndex)

  return (
    <>
      <HomeOpening
        heading={clean(hero?.heading) ?? t("hero_heading")}
        text={hero ? clean(hero.subheading) : t("hero_text")}
        ctaLabel={hero ? clean(hero.ctaLabel) : t("hero_cta")}
        ctaHref={hero ? clean(hero.ctaHref) : `#${CLASSES_ANCHOR}`}
        imageAlt={t("hero_alt")}
        filmPauseLabel={t("film_pause")}
        filmPlayLabel={t("film_play")}
      />
      <UpcomingClasses locale={locale} classes={classes} />
      {rest.length > 0 ? (
        <div className="home-rest">
          <BlockRenderer blocks={rest} />
        </div>
      ) : null}
    </>
  )
}

"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { Link, usePathname } from "@/i18n/navigation"
import { LocaleSwitcher } from "./LocaleSwitcher"
import { MobileNav } from "./MobileNav"
import { NavLinks } from "./NavLinks"
import "./header.css"

type Tone = "photo" | "over" | "solid"

interface HeaderBarProps {
  shop: boolean
  online: boolean
  labels: { brandHome: string; mainNav: string }
}

/**
 * Logo, links, language and (on phones) a visible Book link beside the menu.
 * `[data-home-hero]` is the picture on the home page; its position decides the tone.
 */
export function HeaderBar({ shop, online, labels }: HeaderBarProps) {
  const t = useTranslations("layout.nav")
  const pathname = usePathname()
  const isHome = pathname === "/"
  const ref = useRef<HTMLElement>(null)
  const [homeTone, setHomeTone] = useState<Tone>("photo")

  useEffect(() => {
    if (!isHome) return
    const header = ref.current
    const hero = document.querySelector<HTMLElement>("[data-home-hero]")
    if (!header || !hero) {
      setHomeTone("solid")
      return
    }
    const headline = hero.querySelector("h1")
    const settle = () => {
      const height = header.offsetHeight
      const past = hero.getBoundingClientRect().bottom <= height + 1
      const over = !past && window.scrollY > 8 && !!headline && headline.getBoundingClientRect().top < height
      setHomeTone(past ? "solid" : over ? "over" : "photo")
    }
    settle()
    window.addEventListener("scroll", settle, { passive: true })
    window.addEventListener("resize", settle)
    return () => {
      window.removeEventListener("scroll", settle)
      window.removeEventListener("resize", settle)
    }
  }, [isHome])

  const tone: Tone = isHome ? homeTone : "solid"

  return (
    <header
      ref={ref}
      className="site-header"
      data-tone={tone}
      data-home={isHome ? "" : undefined}
    >
      <Link href="/" aria-label={labels.brandHome} className="site-logo">
        <Image src="/brand/logo-horizontal-color.png" alt="" width={128} height={56} priority={!isHome} className="logo-light" />
        {isHome ? <Image src="/brand/logo-on-dark.png" alt="" width={128} height={56} priority className="logo-dark" /> : null}
      </Link>
      <nav aria-label={labels.mainNav} className="site-nav hidden md:block">
        <NavLinks shop={shop} online={online} />
      </nav>
      <LocaleSwitcher className="ml-3 hidden md:block" />
      {isHome ? (
        <a href="#classes" className="site-book">
          {t("book")}
        </a>
      ) : (
        <Link href="/courses" className="site-book">
          {t("book")}
        </Link>
      )}
      <MobileNav shop={shop} online={online} />
    </header>
  )
}

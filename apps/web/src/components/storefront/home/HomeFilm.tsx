"use client"

import { useEffect, useRef, useState } from "react"

const FILM_SRC = "/home/film.mp4"

/** Five seconds without progress, in a visible tab, count as a failure. */
const STALL_SECONDS = 5

interface NetworkInformation {
  saveData?: boolean
}

/**
 * The opening film. It plays once, muted, over the finished photo, then fades to it.
 * The hero root (`[data-home-hero]`) carries the state in `data-film`:
 *   unset   before this component runs: the first frame (`.home-first`) is showing, the photo is hidden
 *   playing the film runs
 *   rest    the photo shows (film finished, failed, stalled, reduced motion or data saver)
 * `data-moving` is set once the film shows its own frames, and the first frame's image goes.
 * Reduced motion also hides the film in CSS, so it never flashes before this runs.
 * The film is served from this site (public/home); no other domain is asked.
 */
export function HomeFilm() {
  const ref = useRef<HTMLVideoElement>(null)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    const film = ref.current
    const hero = film?.closest<HTMLElement>("[data-home-hero]")
    if (!film || !hero) return

    let done = false
    let removal: ReturnType<typeof setTimeout> | undefined
    let last = -1
    let idle = 0

    const rest = () => {
      if (done) return
      done = true
      clearInterval(watch)
      hero.dataset.film = "rest"
      removal = setTimeout(() => setGone(true), 600)
    }
    const watch = setInterval(() => {
      if (document.hidden) return
      idle = film.currentTime === last ? idle + 1 : 0
      last = film.currentTime
      if (idle >= STALL_SECONDS) rest()
    }, 1000)

    const still = window.matchMedia("(prefers-reduced-motion: reduce)")
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection
    if (still.matches || connection?.saveData) {
      rest()
      return () => {
        clearInterval(watch)
        clearTimeout(removal)
      }
    }

    const photo = hero.querySelector<HTMLImageElement>(".home-photo")
    const firstFrame = hero.querySelector<HTMLImageElement>(".home-first")
    const onMoving = () => {
      if (film.currentTime === 0) return
      hero.dataset.moving = ""
      film.removeEventListener("timeupdate", onMoving)
    }
    const onEnded = () => {
      clearInterval(watch)
      // The last frame stays if the photo itself is missing.
      if (photo) photo.decode().then(rest, () => {})
      else rest()
    }

    hero.dataset.film = "playing"
    film.addEventListener("error", rest)
    film.addEventListener("ended", onEnded)
    film.addEventListener("timeupdate", onMoving)
    still.addEventListener("change", rest)
    film.muted = true
    if (!film.getAttribute("src")) film.src = FILM_SRC

    // Once both pictures are in, the finished photo's empty background shows beside the film (wide screens).
    Promise.all([firstFrame?.decode(), photo?.decode()]).then(
      () => {
        if (!done) hero.dataset.lit = ""
      },
      () => {},
    )
    film.play()?.catch(rest)

    return () => {
      clearInterval(watch)
      clearTimeout(removal)
      film.removeEventListener("error", rest)
      film.removeEventListener("ended", onEnded)
      film.removeEventListener("timeupdate", onMoving)
      still.removeEventListener("change", rest)
    }
  }, [])

  if (gone) return null
  return (
    <video
      ref={ref}
      className="home-film"
      muted
      playsInline
      preload="none"
      disablePictureInPicture
      aria-hidden="true"
      tabIndex={-1}
    />
  )
}

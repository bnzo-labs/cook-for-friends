"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

const FILM_SRC = "/home/film.mp4"

/** Five seconds without progress, in a visible tab, count as a failure. */
const STALL_SECONDS = 5

interface NetworkInformation {
  saveData?: boolean
}

export interface HomeFilmProps {
  /** Name of the button while the film plays ("Pause the film"). */
  pauseLabel: string
  /** Name of the button while the film is paused ("Play the film"). */
  playLabel: string
}

type Phase = "idle" | "playing" | "paused" | "over"

/**
 * The opening film. It plays once, muted, over the finished photo, then fades to it.
 * The hero root (`[data-home-hero]`) carries the state in `data-film`:
 *   unset   before this component runs: the first frame (`.home-first`) is showing, the photo is hidden
 *   playing the film runs
 *   rest    the photo shows (film finished, failed, stalled, reduced motion or data saver)
 * `data-moving` is set once the film shows its own frames, and the first frame's image goes.
 * Reduced motion also hides the film in CSS, so it never flashes before this runs.
 * The film is served from this site (public/home); no other domain is asked.
 *
 * The film lasts longer than 5 seconds, so the visitor can pause it (WCAG 2.2.2). The button exists only while
 * the film plays or is paused: never with reduced motion, data saver, a failed film or once it has ended.
 * A film the visitor paused is not a stalled film: the stall watch skips it, however long the pause.
 * The button is drawn in the words' block, right after the opening's own button (a portal), outside the film's
 * masks and the picture's clipping.
 */
export function HomeFilm({ pauseLabel, playLabel }: HomeFilmProps) {
  const ref = useRef<HTMLVideoElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const pausedByVisitor = useRef(false)
  const [gone, setGone] = useState(false)
  const [phase, setPhase] = useState<Phase>("idle")
  const [slot, setSlot] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const film = ref.current
    const root = film?.closest<HTMLElement>("[data-home-hero]")
    if (!film || !root) return
    const hero: HTMLElement = root
    setSlot(hero.querySelector<HTMLElement>(".home-copy"))

    let done = false
    let removal: ReturnType<typeof setTimeout> | undefined
    let last = -1
    let idle = 0

    // The button is about to go: if it has focus, hand it to the button of the opening, not to the top of the page.
    const release = () => {
      if (button.current && document.activeElement === button.current) {
        const next = hero.querySelector<HTMLElement>(".home-cta")
        if (next) next.focus()
        else {
          const heading = hero.querySelector<HTMLElement>("h1")
          heading?.setAttribute("tabindex", "-1")
          heading?.focus()
        }
      }
      pausedByVisitor.current = false
      setPhase("over")
    }
    const rest = () => {
      if (done) return
      done = true
      clearInterval(watch)
      release()
      hero.dataset.film = "rest"
      removal = setTimeout(() => setGone(true), 600)
    }
    const watch = setInterval(() => {
      if (document.hidden) return
      if (pausedByVisitor.current) {
        idle = 0
        return
      }
      idle = film.currentTime === last ? idle + 1 : 0
      last = film.currentTime
      if (idle >= STALL_SECONDS) rest()
    }, 1000)

    const still = window.matchMedia("(prefers-reduced-motion: reduce)")
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection
    if (still.matches || connection?.saveData) {
      rest()
      return () => {
        done = true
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
      // The button goes with the film, whatever happens to the photo.
      release()
      // The last frame stays if the photo itself is missing.
      if (photo) photo.decode().then(rest, () => {})
      else rest()
    }
    // Only the button's own pause counts as the visitor's (it sets the flag). Any other pause is left to the stall watch.
    const onPause = () => {
      if (done || film.ended || !pausedByVisitor.current) return
      setPhase("paused")
    }
    // The button exists only once the film really plays: after the first `playing`, and again after a resume.
    const onPlaying = () => {
      if (done) return
      pausedByVisitor.current = false
      idle = 0
      last = -1
      setPhase("playing")
    }

    hero.dataset.film = "playing"
    film.addEventListener("error", rest)
    film.addEventListener("ended", onEnded)
    film.addEventListener("timeupdate", onMoving)
    film.addEventListener("pause", onPause)
    film.addEventListener("playing", onPlaying)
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

    // A pause rejects the pending play() with an AbortError: that is not a failure.
    film.play()?.catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return
      rest()
    })

    return () => {
      done = true
      clearInterval(watch)
      clearTimeout(removal)
      film.removeEventListener("error", rest)
      film.removeEventListener("ended", onEnded)
      film.removeEventListener("timeupdate", onMoving)
      film.removeEventListener("pause", onPause)
      film.removeEventListener("playing", onPlaying)
      still.removeEventListener("change", rest)
    }
  }, [])

  function toggle() {
    const film = ref.current
    if (!film) return
    if (film.paused) {
      // From here a film that does not move is a stalled film again, not a paused one.
      pausedByVisitor.current = false
      film.play()?.catch(() => {})
    } else {
      pausedByVisitor.current = true
      film.pause()
    }
  }

  const showButton = slot && (phase === "playing" || phase === "paused")
  return (
    <>
      {gone ? null : (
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
      )}
      {showButton
        ? createPortal(
            <button
              ref={button}
              type="button"
              className="home-film-toggle"
              data-film-toggle={phase}
              onClick={toggle}
            >
              <span className="sr-only">{phase === "paused" ? playLabel : pauseLabel}</span>
              <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
                {phase === "paused" ? (
                  <path d="M6 3.5v13l11-6.5z" fill="currentColor" />
                ) : (
                  <path d="M5 3.5h3.5v13H5zM11.5 3.5H15v13h-3.5z" fill="currentColor" />
                )}
              </svg>
            </button>,
            slot,
          )
        : null}
    </>
  )
}

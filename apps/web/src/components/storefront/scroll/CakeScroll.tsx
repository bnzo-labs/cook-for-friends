"use client"

import { useEffect, useRef } from "react"
import { startCakeScroll } from "./controller"
import { MEDIA_BASE, REDUCED_QUERY, TALL_QUERY } from "./frames"
import styles from "./cake-scroll.module.css"

interface CakeScrollProps {
  /** Text description of the scene (the pictures carry no text of their own). */
  description: string
  skipLabel: string
  /** In-page id of the element the skip link jumps to. */
  skipTargetId: string
}

/**
 * Scroll-driven cake sequence. The start picture is in the server HTML; the
 * video is loaded after hydration and only when motion is allowed.
 */
export function CakeScroll({ description, skipLabel, skipTargetId }: CakeScrollProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const track = trackRef.current
    const stage = stageRef.current
    const video = videoRef.current
    if (!track || !stage || !video) return
    return startCakeScroll({ track, stage, video })
  }, [])

  return (
    <>
      <a href={`#${skipTargetId}`} className={styles.skip}>
        {skipLabel}
      </a>
      <div ref={trackRef} className={styles.track} data-testid="cake-track">
        <div ref={stageRef} className={styles.stage} role="img" aria-label={description} data-testid="cake-stage">
          <picture>
            <source media={`${REDUCED_QUERY} and ${TALL_QUERY}`} srcSet={`${MEDIA_BASE}/tall-end.webp`} />
            <source media={REDUCED_QUERY} srcSet={`${MEDIA_BASE}/wide-end.webp`} />
            <source media={TALL_QUERY} srcSet={`${MEDIA_BASE}/tall-start.webp`} />
            <img
              src={`${MEDIA_BASE}/wide-start.webp`}
              alt=""
              width={1600}
              height={900}
              fetchPriority="high"
              data-testid="cake-still"
            />
          </picture>
          <video
            ref={videoRef}
            className={styles.video}
            muted
            playsInline
            preload="auto"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="cake-video"
          />
          <div className={styles.fade} aria-hidden="true" />
        </div>
      </div>
    </>
  )
}

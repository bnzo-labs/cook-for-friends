import {
  FPS,
  REDUCED_QUERY,
  SEEK_TIMEOUT_MS,
  TALL_QUERY,
  ease,
  fadeAmount,
  frameTime,
  framePosition,
  mediaUrl,
  scrollProgress,
  type Format,
  type Shape,
} from "./frames"

export interface CakeScrollElements {
  track: HTMLElement
  stage: HTMLElement
  video: HTMLVideoElement
}

/**
 * Drives the scene: scrolling sets `video.currentTime`, one jump at a time.
 * The video is never played (apart from one start/pause on first touch so that
 * iPhones draw a paused video). Returns a function that removes everything.
 */
export function startCakeScroll({ track, stage, video }: CakeScrollElements): () => void {
  const tallMql = matchMedia(TALL_QUERY)
  const reducedMql = matchMedia(REDUCED_QUERY)
  const formatCache = new Map<Shape, Promise<Format>>()

  let running = false
  let visible = false
  let raf = 0
  let loadToken = 0
  let position = 0
  let shown = -1
  let busySince = 0
  let before = 0
  let format: Format = "mp4"
  let destroyed = false

  const shape = (): Shape => (tallMql.matches ? "tall" : "wide")

  // WebM (AV1) is about half the size but only scrolls well where it decodes in hardware.
  const pickFormat = (s: Shape): Promise<Format> => {
    const cached = formatCache.get(s)
    if (cached) return cached
    const dims = s === "tall" ? { width: 720, height: 1600 } : { width: 1600, height: 900 }
    const result = (async (): Promise<Format> => {
      try {
        const info = await navigator.mediaCapabilities.decodingInfo({
          type: "file",
          video: {
            contentType: 'video/webm; codecs="av01.0.08M.08"',
            ...dims,
            bitrate: 1_500_000,
            framerate: FPS,
          },
        })
        return info.supported && info.smooth && info.powerEfficient ? "webm" : "mp4"
      } catch {
        return "mp4"
      }
    })()
    formatCache.set(s, result)
    return result
  }

  const setReady = (ready: boolean) => stage.toggleAttribute("data-ready", ready)
  const setFailed = (failed: boolean) => track.toggleAttribute("data-failed", failed)

  const load = (f: Format) => {
    format = f
    setReady(false)
    shown = -1
    busySince = 0
    video.src = mediaUrl(shape(), f)
    video.load()
  }

  const loadForShape = async () => {
    const token = ++loadToken
    const f = await pickFormat(shape())
    if (destroyed || !running || token !== loadToken) return
    setFailed(false)
    load(f)
  }

  const unload = () => {
    loadToken++
    video.removeAttribute("src")
    video.load()
    setReady(false)
  }

  const seek = (index: number, now: number) => {
    // One jump at a time; a jump that never answers is given up after a second.
    if (video.readyState < 1 || (busySince && now - busySince < SEEK_TIMEOUT_MS)) return
    busySince = now
    shown = index
    video.currentTime = frameTime(index)
  }

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick)
    const elapsed = now - before
    before = now
    const pinnedTop = parseFloat(getComputedStyle(stage).top) || 0
    const range = track.offsetHeight - stage.offsetHeight
    const progress = scrollProgress(pinnedTop - track.getBoundingClientRect().top, range)
    position = ease(position, framePosition(progress), elapsed)
    const index = Math.round(position)
    if (index !== shown) seek(index, now)
    stage.style.setProperty("--cake-fade", fadeAmount(progress).toFixed(3))
  }

  const syncLoop = () => {
    const want = running && visible
    if (want && !raf) {
      before = performance.now()
      raf = requestAnimationFrame(tick)
    } else if (!want && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }

  const onSeeked = () => {
    busySince = 0
    if (video.readyState >= 2) setReady(true)
  }
  const onError = () => {
    if (!video.getAttribute("src")) return
    if (format === "webm") {
      load("mp4")
    } else {
      // Nothing can be shown: the still stays and the scene shrinks to one screen.
      setReady(false)
      setFailed(true)
    }
  }
  // iPhones only draw a paused video after it has been started once.
  const onTouch = () => {
    video
      .play()
      .then(() => {
        video.pause()
        shown = -1
        busySince = 0
      })
      .catch(() => {})
  }
  const onShapeChange = () => {
    if (running) void loadForShape()
  }

  const start = () => {
    if (running || destroyed || reducedMql.matches) return
    running = true
    addEventListener("touchstart", onTouch, { once: true, passive: true })
    syncLoop()
    void loadForShape()
  }
  const stop = () => {
    if (!running) return
    running = false
    removeEventListener("touchstart", onTouch)
    syncLoop()
    unload()
  }
  const onReducedChange = () => (reducedMql.matches ? stop() : start())

  const observer = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting)
    syncLoop()
  })

  video.addEventListener("seeked", onSeeked)
  video.addEventListener("error", onError)
  tallMql.addEventListener("change", onShapeChange)
  reducedMql.addEventListener("change", onReducedChange)
  observer.observe(track)
  start()

  return () => {
    destroyed = true
    stop()
    observer.disconnect()
    video.removeEventListener("seeked", onSeeked)
    video.removeEventListener("error", onError)
    tallMql.removeEventListener("change", onShapeChange)
    reducedMql.removeEventListener("change", onReducedChange)
  }
}

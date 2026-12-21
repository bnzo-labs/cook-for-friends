import { describe, expect, it } from "vitest"

import { lessonHasVideo } from "../lesson-video"

describe("lessonHasVideo", () => {
  it.each([null, "none"])("%s: text lesson, no player", (status) => {
    expect(lessonHasVideo(status)).toBe(false)
  })

  it.each(["ready", "processing", "errored"])("%s: a video exists, the player decides what to show", (status) => {
    expect(lessonHasVideo(status)).toBe(true)
  })
})

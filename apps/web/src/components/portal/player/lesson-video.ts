/** A lesson without a video leads with its text: no player, no placeholder. */
export function lessonHasVideo(videoStatus: string | null): boolean {
  return videoStatus !== null && videoStatus !== "none"
}

/**
 * Makes a `payload` command fail when it ends before its work is done.
 *
 * Payload's bin starts with `void start()` and always ends with `process.exit()`. When Node runs
 * out of pending work while the bin is still loading, the process ends by itself with status 0:
 * `payload migrate` then applies no migration and still looks successful.
 *
 * `beforeExit` fires only for that kind of ending, never after `process.exit()`.
 */
import { isMainThread } from "node:worker_threads"

export const UNFINISHED = 70

if (isMainThread) {
  process.on("beforeExit", () => {
    console.error("payload: the command ended before it finished. Nothing after this point ran. Run it again.")
    process.exit(UNFINISHED)
  })
}

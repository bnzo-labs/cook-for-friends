import { blank, type Draft } from "./rules"

/** One draft per signed-in user, for this tab only. */
export const draftKey = (user: string | number) => `cff-add-class-draft:${user}`

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">

function storage(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage
  } catch {
    return null
  }
}

const LEVELS = ["", "beginner", "intermediate", "advanced"]

/** The saved values, or null when there are none, nothing was typed, or the shape doesn't fit. */
export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null
  const found = data as Record<string, unknown>
  const keys = Object.keys(blank) as (keyof Draft)[]
  if (!keys.every(k => typeof found[k] === "string")) return null
  const draft = Object.fromEntries(keys.map(k => [k, found[k] as string])) as Draft
  if (!LEVELS.includes(draft.level)) return null
  return keys.some(k => draft[k] !== blank[k]) ? draft : null
}

export function readDraft(key: string, store: Store | null = storage()): Draft | null {
  try {
    return parseDraft(store?.getItem(key) ?? null)
  } catch {
    return null
  }
}

export function writeDraft(key: string, draft: Draft, store: Store | null = storage()) {
  try {
    store?.setItem(key, JSON.stringify(draft))
  } catch {
    // Storage full or blocked: the form still works, it just isn't kept.
  }
}

export function clearDraft(key: string, store: Store | null = storage()) {
  try {
    store?.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}

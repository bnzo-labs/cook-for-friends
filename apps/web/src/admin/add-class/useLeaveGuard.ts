"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"

/** Links that stay in this tab. In a top window `_top` and `_parent` are the same tab as `_self`. */
const SAME_TAB = new Set(["", "_self", "_top", "_parent"])

/**
 * With something typed, every link that stays in this tab asks first. Ctrl, Cmd, Shift and middle
 * clicks open another tab and don't ask. Back and Forward leave without asking: the typed values
 * are kept in the draft store. The browser's own prompt covers a reload or a closed tab.
 * `leave` turns the guard off for a save that worked.
 */
export function useLeaveGuard(dirty: boolean, onDiscard: () => void) {
  const router = useRouter()
  const leaving = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const pending = useRef<string | null>(null)

  useEffect(() => {
    if (!dirty) return
    const onClick = (e: MouseEvent) => {
      if (leaving.current || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!a || a.closest("dialog")) return
      if (!SAME_TAB.has((a.target ?? "").toLowerCase()) || a.hasAttribute("download") || a.origin !== location.origin) return
      if (a.pathname + a.search === location.pathname + location.search) return
      e.preventDefault()
      e.stopPropagation()
      pending.current = a.pathname + a.search + a.hash
      if (!dialog.current?.open) dialog.current?.showModal()
    }
    const warn = (e: BeforeUnloadEvent) => { if (!leaving.current) e.preventDefault() }
    document.addEventListener("click", onClick, true)
    window.addEventListener("beforeunload", warn)
    return () => {
      document.removeEventListener("click", onClick, true)
      window.removeEventListener("beforeunload", warn)
    }
  }, [dirty])

  /** Any way the dialog closes keeps the form, unless Discard was chosen. */
  function onClose() {
    pending.current = null
  }

  function discard() {
    const href = pending.current
    leaving.current = true
    onDiscard()
    dialog.current?.close()
    pending.current = null
    if (href) router.push(href, { scroll: false })
  }

  /** Call just before leaving on purpose, after a save that worked. */
  const leave = () => { leaving.current = true }

  return { dialog, leave, onClose, discard }
}
